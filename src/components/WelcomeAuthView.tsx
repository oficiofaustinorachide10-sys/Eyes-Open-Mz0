import React, { useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import { Heart, Lock, ArrowRight, Loader2, CheckCircle2, LogOut, ShieldCheck } from 'lucide-react';
import welcomeHeroImg from '../assets/images/vamos_amor_welcome_hero_1796932893460.jpg';
import {
  ALICE_FULL_NAME,
  OFICIO_FULL_NAME,
  claimOficioIdentity,
  completeAliceBinding,
  logoutExclusive,
  matchAuthorizedName,
  prepareAliceVerification,
  verifyAliceAnswersOnServer,
} from '../lib/authService';
import { UserProfile } from '../types';

interface WelcomeAuthViewProps {
  pendingIdentityUser: FirebaseUser | null;
  pendingAliceUser: FirebaseUser | null;
  pendingOficioProfile: UserProfile | null;
  loadingAuth: boolean;
  errorMessage: string | null;
  onGoogleSignIn: (intent: 'onboarding' | 'returning') => Promise<void>;
  onOficioBound: (profile: UserProfile) => void;
  onConfirmOficioWelcome: () => void;
  onProceedToAliceQuiz: (fbUser: FirebaseUser) => void;
  onAliceBound: (profile: UserProfile) => void;
  onCancelPendingAuth: () => Promise<void>;
}

export const WelcomeAuthView: React.FC<WelcomeAuthViewProps> = ({
  pendingIdentityUser,
  pendingAliceUser,
  pendingOficioProfile,
  loadingAuth,
  errorMessage: externalError,
  onGoogleSignIn,
  onOficioBound,
  onConfirmOficioWelcome,
  onProceedToAliceQuiz,
  onAliceBound,
  onCancelPendingAuth,
}) => {
  const [localError, setLocalError] = useState<string | null>(null);

  // Mandatory identity form state (shown right after Google sync for unbound accounts)
  const [fullNameInput, setFullNameInput] = useState('');
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [verifyingIdentity, setVerifyingIdentity] = useState(false);

  // Alice 3-question verification state
  const [answer1, setAnswer1] = useState('');
  const [answer2, setAnswer2] = useState('');
  const [answer3, setAnswer3] = useState('');
  const [questionErrors, setQuestionErrors] = useState<{
    answer1?: boolean;
    answer2?: boolean;
    answer3?: boolean;
  }>({});
  const [aliceRevealedCode, setAliceRevealedCode] = useState<string | null>(null);
  const [verifyingAnswers, setVerifyingAnswers] = useState(false);
  const [bindingAlice, setBindingAlice] = useState(false);

  const errorMessage = localError || externalError;

  const handleResetAllFlows = async () => {
    setFullNameInput('');
    setAcceptedPrivacy(false);
    setAliceRevealedCode(null);
    setAnswer1('');
    setAnswer2('');
    setAnswer3('');
    setQuestionErrors({});
    setLocalError(null);
    await logoutExclusive();
    await onCancelPendingAuth();
  };

  const handleSubmitMandatoryIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingIdentityUser) return;

    setLocalError(null);
    const matchedName = matchAuthorizedName(fullNameInput);

    if (!matchedName) {
      setLocalError(
        'Nome não aceite. Apenas Ofício Faustino Rachide ou Alice Samuel Banda podem aceder a VAMOS AMOR!.'
      );
      return;
    }

    if (!acceptedPrivacy) {
      setLocalError('Confirme o campo obrigatório de privacidade antes de continuar.');
      return;
    }

    setVerifyingIdentity(true);
    try {
      if (matchedName === OFICIO_FULL_NAME) {
        const profile = await claimOficioIdentity(pendingIdentityUser, fullNameInput);
        setFullNameInput('');
        setAcceptedPrivacy(false);
        onOficioBound(profile);
      } else if (matchedName === ALICE_FULL_NAME) {
        const check = await prepareAliceVerification(pendingIdentityUser, fullNameInput);
        setFullNameInput('');
        setAcceptedPrivacy(false);
        if (check.alreadyBound && check.profile) {
          onAliceBound(check.profile);
        } else {
          onProceedToAliceQuiz(pendingIdentityUser);
        }
      }
    } catch (err: any) {
      setLocalError(err?.message || 'Não foi possível validar a sua identidade. Tente novamente.');
    } finally {
      setVerifyingIdentity(false);
    }
  };

  const handleVerifyAliceQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingAliceUser) return;

    setLocalError(null);
    setQuestionErrors({});
    setVerifyingAnswers(true);

    try {
      const res = await verifyAliceAnswersOnServer(pendingAliceUser, {
        answer1,
        answer2,
        answer3,
      });

      if (!res.verified || !res.inviteCode) {
        setQuestionErrors(res.errors || {});
        setLocalError(
          res.message || 'Alguma das respostas não está correcta. Pense com carinho e tente novamente.'
        );
        return;
      }

      setAliceRevealedCode(res.inviteCode);
    } catch (err: any) {
      setLocalError(err?.message || 'Erro ao verificar as respostas. Tente novamente.');
    } finally {
      setVerifyingAnswers(false);
    }
  };

  const handleConfirmAliceInviteCode = async () => {
    if (!pendingAliceUser || !aliceRevealedCode) return;
    setLocalError(null);
    setBindingAlice(true);
    try {
      const profile = await completeAliceBinding(pendingAliceUser, aliceRevealedCode);
      onAliceBound(profile);
    } catch (err: any) {
      setLocalError(err?.message || 'Não foi possível associar a conta de Alice. Tente novamente.');
    } finally {
      setBindingAlice(false);
    }
  };

  // Screen 3.1: Special welcome for Ofício Faustino Rachide
  if (pendingOficioProfile) {
    return (
      <div className="min-h-screen bg-[#FDFBFA] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-[#EFE4E7] rounded-3xl p-8 sm:p-10 text-center space-y-6 shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#FAF1F3] border border-[#E6D5B8] flex items-center justify-center text-[#6B1D36]">
            <Heart className="w-6 h-6 fill-[#6B1D36]" />
          </div>

          <div className="space-y-3">
            <p className="text-xs uppercase tracking-[0.22em] text-[#C59B57] font-semibold">
              VAMOS AMOR!
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#23151B]">
              Seja bem-vindo, Ofício! ❤️
            </h1>
            <p className="text-base text-[#6E565F] leading-relaxed">
              O vosso espaço de memórias está à espera de novas histórias.
            </p>
          </div>

          <button
            type="button"
            onClick={onConfirmOficioWelcome}
            className="w-full min-h-[48px] py-3.5 px-6 rounded-xl bg-[#6B1D36] hover:bg-[#531428] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>Entrar no nosso espaço</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // Screen 3.2: Special verification experience for Alice Samuel Banda
  if (pendingAliceUser) {
    return (
      <div className="min-h-screen bg-[#FDFBFA] flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-xl w-full bg-white border border-[#EFE4E7] rounded-3xl p-6 sm:p-10 space-y-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-[#F2E4E8] pb-4">
            <span className="font-editorial text-2xl font-semibold text-[#6B1D36]">
              VAMOS AMOR!
            </span>
            <button
              type="button"
              onClick={handleResetAllFlows}
              className="min-h-[40px] px-3 text-xs text-[#6E565F] hover:text-[#6B1D36] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
          </div>

          {!aliceRevealedCode ? (
            <>
              <div className="space-y-2">
                <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#23151B]">
                  Olá, Alice! Tudo bem? ❤️
                </h1>
                <p className="text-sm sm:text-base text-[#6E565F] leading-relaxed">
                  O seu parceiro deixou um código de acesso para lhe entregar.
                  <br />
                  Mas antes, quero confiar que realmente és a Alice que ele ama.
                </p>
              </div>

              <form onSubmit={handleVerifyAliceQuiz} className="space-y-5">
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-[#23151B]">
                    1. O que gostas de comer? Ou seja, qual é o teu prato principal?
                  </label>
                  <input
                    type="text"
                    required
                    value={answer1}
                    onChange={(e) => setAnswer1(e.target.value)}
                    placeholder="Escreva a sua resposta..."
                    className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FDFBFA] border text-sm text-[#23151B] placeholder:text-[#A48E96] focus:outline-none focus:ring-2 focus:ring-[#6B1D36]/20 ${
                      questionErrors.answer1 ? 'border-red-500' : 'border-[#E6D7DC] focus:border-[#6B1D36]'
                    }`}
                  />
                  {questionErrors.answer1 && (
                    <p className="text-xs text-red-700">Esta resposta não está correcta.</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-[#23151B]">
                    2. Qual é a comida preferida do teu parceiro?
                  </label>
                  <input
                    type="text"
                    required
                    value={answer2}
                    onChange={(e) => setAnswer2(e.target.value)}
                    placeholder="Escreva a sua resposta..."
                    className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FDFBFA] border text-sm text-[#23151B] placeholder:text-[#A48E96] focus:outline-none focus:ring-2 focus:ring-[#6B1D36]/20 ${
                      questionErrors.answer2 ? 'border-red-500' : 'border-[#E6D7DC] focus:border-[#6B1D36]'
                    }`}
                  />
                  {questionErrors.answer2 && (
                    <p className="text-xs text-red-700">Esta resposta não está correcta.</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-[#23151B]">
                    3. Qual é o nome da vossa futura filha?
                  </label>
                  <input
                    type="text"
                    required
                    value={answer3}
                    onChange={(e) => setAnswer3(e.target.value)}
                    placeholder="Escreva a sua resposta..."
                    className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FDFBFA] border text-sm text-[#23151B] placeholder:text-[#A48E96] focus:outline-none focus:ring-2 focus:ring-[#6B1D36]/20 ${
                      questionErrors.answer3 ? 'border-red-500' : 'border-[#E6D7DC] focus:border-[#6B1D36]'
                    }`}
                  />
                  {questionErrors.answer3 && (
                    <p className="text-xs text-red-700">Esta resposta não está correcta.</p>
                  )}
                </div>

                {errorMessage && (
                  <div className="p-3.5 rounded-xl bg-[#FAF1F3] border border-[#E7C6D0] text-xs sm:text-sm text-[#6B1D36]">
                    {errorMessage}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={verifyingAnswers}
                  className="w-full min-h-[48px] py-3 px-6 rounded-xl bg-[#6B1D36] hover:bg-[#531428] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {verifyingAnswers ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>A verificar respostas...</span>
                    </>
                  ) : (
                    <>
                      <span>Confirmar respostas</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </>
          ) : (
            <div className="space-y-6 text-center py-2">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#FAF1F3] border border-[#E6D5B8] flex items-center justify-center text-[#6B1D36]">
                <CheckCircle2 className="w-7 h-7" />
              </div>

              <div className="space-y-2">
                <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#23151B]">
                  Parabéns, Alice! ❤️
                </h1>
                <p className="text-sm sm:text-base text-[#6E565F] leading-relaxed">
                  Parece que passaste no nosso pequeno teste.
                  <br />
                  O Ofício deixou algo especial para ti.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-[#FAF1F3] border border-[#E6D5B8] space-y-2">
                <p className="text-xs uppercase tracking-[0.2em] text-[#6E565F]">
                  O teu código de convite exclusivo
                </p>
                <p className="font-editorial text-4xl font-semibold tracking-wider text-[#6B1D36]">
                  {aliceRevealedCode}
                </p>
                <p className="text-xs text-[#6E565F]">
                  Este código associa permanentemente a tua conta Google ao vosso espaço privado.
                </p>
              </div>

              {errorMessage && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {errorMessage}
                </div>
              )}

              <button
                type="button"
                disabled={bindingAlice}
                onClick={handleConfirmAliceInviteCode}
                className="w-full min-h-[48px] py-3.5 px-6 rounded-xl bg-[#6B1D36] hover:bg-[#531428] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {bindingAlice ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>A preparar o teu espaço...</span>
                  </>
                ) : (
                  <>
                    <span>Continuar com o código {aliceRevealedCode}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Mandatory Identification Screen after Google account sync
  if (pendingIdentityUser) {
    return (
      <div className="min-h-screen bg-[#FDFBFA] flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-lg w-full bg-white border border-[#EFE4E7] rounded-3xl p-6 sm:p-10 space-y-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-[#F2E4E8] pb-4">
            <span className="font-editorial text-2xl font-semibold text-[#6B1D36]">
              VAMOS AMOR!
            </span>
            <button
              type="button"
              onClick={handleResetAllFlows}
              className="min-h-[40px] px-3 text-xs text-[#6E565F] hover:text-[#6B1D36] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Trocar conta</span>
            </button>
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs text-[#C59B57] font-semibold uppercase tracking-[0.18em]">
              <ShieldCheck className="w-4 h-4" />
              <span>Identificação Obrigatória</span>
            </div>
            <h1 className="font-editorial text-3xl font-semibold text-[#23151B]">
              Confirme quem está a entrar ❤️
            </h1>
            <p className="text-sm text-[#6E565F] leading-relaxed">
              Conta Google sincronizada:{' '}
              <span className="font-medium text-[#23151B]">{pendingIdentityUser.email}</span>.
              Preencha os campos obrigatórios para validar o seu acesso exclusivo.
            </p>
          </div>

          <form onSubmit={handleSubmitMandatoryIdentity} className="space-y-5">
            <div className="space-y-1.5">
              <label htmlFor="mandatory-full-name" className="block text-sm font-medium text-[#23151B]">
                Nome completo <span className="text-[#6B1D36]">*</span>
              </label>
              <input
                id="mandatory-full-name"
                type="text"
                required
                autoFocus
                value={fullNameInput}
                onChange={(e) => {
                  setFullNameInput(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="Escreva o seu nome completo"
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FDFBFA] border border-[#E6D7DC] focus:border-[#6B1D36] text-sm text-[#23151B] placeholder:text-[#A48E96] focus:outline-none focus:ring-2 focus:ring-[#6B1D36]/20"
              />
              <p className="text-xs text-[#6E565F]">
                Apenas os dois nomes autorizados (Ofício Faustino Rachide ou Alice Samuel Banda) têm acesso.
              </p>
            </div>

            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#FDFBFA] border border-[#EFE4E7] cursor-pointer">
              <input
                type="checkbox"
                required
                checked={acceptedPrivacy}
                onChange={(e) => {
                  setAcceptedPrivacy(e.target.checked);
                  if (localError) setLocalError(null);
                }}
                className="mt-0.5 h-4 w-4 rounded border-[#D8C5CC] text-[#6B1D36] focus:ring-[#6B1D36]"
              />
              <span className="text-xs sm:text-sm text-[#4F3B43] leading-relaxed">
                Confirmo que esta conta Google é pessoal e estou autorizado(a) a aceder ao espaço privado de VAMOS AMOR!. <span className="text-[#6B1D36]">*</span>
              </span>
            </label>

            {errorMessage && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-[#FAF1F3] border border-[#E7C6D0] text-xs sm:text-sm text-[#6B1D36] leading-relaxed"
              >
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={verifyingIdentity}
              className="w-full min-h-[48px] py-3.5 px-6 rounded-xl bg-[#6B1D36] hover:bg-[#531428] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {verifyingIdentity ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>A validar identidade...</span>
                </>
              ) : (
                <>
                  <span>Verificar e continuar</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Main Welcome / Login Landing View
  return (
    <div className="min-h-screen bg-[#FDFBFA] text-[#23151B] flex flex-col">
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-14 items-center">
        <div className="space-y-8 max-w-xl">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.22em] text-[#C59B57] font-semibold">
              <Lock className="w-3.5 h-3.5" />
              <span>Espaço Privado · Ofício &amp; Alice</span>
            </div>

            <h1 className="font-editorial text-5xl sm:text-6xl font-semibold tracking-tight text-[#6B1D36] leading-[1.05]">
              VAMOS AMOR!
            </h1>

            <p className="font-editorial italic text-2xl sm:text-3xl text-[#23151B] leading-snug">
              “Existem momentos que merecem ser guardados para sempre.”
            </p>

            <p className="text-sm sm:text-base text-[#6E565F] leading-relaxed">
              Um refúgio íntimo reservado exclusivamente a Ofício Faustino Rachide e Alice Samuel Banda para partilhar fotografias, vídeos e palavras que o tempo não apaga.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-[#FAF1F3] border border-[#E7C6D0] text-sm text-[#6B1D36] leading-relaxed"
            >
              {errorMessage}
            </div>
          )}

          <div className="space-y-3 pt-1">
            <button
              type="button"
              disabled={loadingAuth}
              onClick={() => {
                setLocalError(null);
                onGoogleSignIn('onboarding');
              }}
              className="w-full sm:w-auto sm:min-w-[300px] min-h-[48px] px-6 py-3.5 rounded-xl bg-[#6B1D36] hover:bg-[#531428] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-3 transition-colors cursor-pointer"
            >
              {loadingAuth ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.98h5.27c-.23 1.22-.92 2.25-1.96 2.94v2.45h3.17c1.86-1.71 2.93-4.23 2.93-7.21 0-.65-.06-1.29-.24-1.16z"
                  />
                  <path
                    fill="currentColor"
                    d="M12.18 21c2.65 0 4.88-.88 6.51-2.38l-3.17-2.45c-.88.59-2 .94-3.34.94-2.57 0-4.74-1.73-5.52-4.06H3.39v2.55C5.01 18.82 8.34 21 12.18 21z"
                  />
                  <path
                    fill="currentColor"
                    d="M6.66 13.05c-.2-.59-.31-1.22-.31-1.87s.11-1.28.31-1.87V6.76H3.39C2.73 8.08 2.35 9.59 2.35 11.18s.38 3.1 1.04 4.42l3.27-2.55z"
                  />
                  <path
                    fill="currentColor"
                    d="M12.18 5.25c1.44 0 2.74.5 3.76 1.47l2.82-2.82C17.05 2.31 14.83 1.36 12.18 1.36 8.34 1.36 5.01 3.54 3.39 6.76l3.27 2.55c.78-2.33 2.95-4.06 5.52-4.06z"
                  />
                </svg>
              )}
              <span className="whitespace-nowrap">Continuar com Google</span>
            </button>

            <div>
              <button
                type="button"
                disabled={loadingAuth}
                onClick={() => {
                  setLocalError(null);
                  onGoogleSignIn('returning');
                }}
                className="w-full sm:w-auto sm:min-w-[300px] min-h-[48px] px-6 py-3.5 rounded-xl bg-white hover:bg-[#FAF1F3] border border-[#E6D7DC] text-[#23151B] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span className="whitespace-nowrap">Já tenho uma conta — Entrar</span>
              </button>
            </div>
          </div>

          <p className="text-xs text-[#6E565F] pt-2">
            Acesso autenticado exclusivamente por Google Firebase · Sem criação de contas públicas.
          </p>
        </div>

        <div className="relative rounded-3xl overflow-hidden border border-[#EFE4E7] bg-gradient-to-br from-[#FAF1F3] to-[#F3DDE3] aspect-[4/3] lg:aspect-[16/12]">
          <img
            src={welcomeHeroImg}
            alt="Cartas seladas com lacre cor de vinho, rosa suave e caneta dourada"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </main>

      <footer className="max-w-6xl w-full mx-auto px-6 py-6 border-t border-[#F2E4E8] text-xs text-[#6E565F] flex flex-col sm:flex-row items-center justify-between gap-2">
        <span>VAMOS AMOR! — Cada momento merece ficar para sempre. ❤️</span>
        <span>Exclusivo para Ofício &amp; Alice</span>
      </footer>
    </div>
  );
};
