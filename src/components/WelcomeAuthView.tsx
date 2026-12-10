import React, { useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import { Heart, Lock, ArrowRight, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import welcomeHeroImg from '../assets/images/vamos_amor_welcome_hero_1796932893460.jpg';
import {
  ALICE_FULL_NAME,
  OFICIO_FULL_NAME,
  claimAliceIdentity,
  claimOficioIdentity,
  logoutExclusive,
  matchAuthorizedName,
} from '../lib/authService';
import { formatUserErrorMessage } from '../lib/errorHandler';
import { UserProfile } from '../types';

interface WelcomeAuthViewProps {
  pendingIdentityUser: FirebaseUser | null;
  pendingOficioProfile: UserProfile | null;
  loadingAuth: boolean;
  errorMessage: string | null;
  onGoogleSignIn: (intent: 'onboarding' | 'returning') => Promise<void>;
  onOficioBound: (profile: UserProfile) => void;
  onConfirmOficioWelcome: () => void;
  onAliceBound: (profile: UserProfile) => void;
  onCancelPendingAuth: () => Promise<void>;
}

export const WelcomeAuthView: React.FC<WelcomeAuthViewProps> = ({
  pendingIdentityUser,
  pendingOficioProfile,
  loadingAuth,
  errorMessage: externalError,
  onGoogleSignIn,
  onOficioBound,
  onConfirmOficioWelcome,
  onAliceBound,
  onCancelPendingAuth,
}) => {
  const [localError, setLocalError] = useState<string | null>(null);

  // Mandatory identity form state (shown right after Google sync for unbound accounts)
  const [fullNameInput, setFullNameInput] = useState('');
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [verifyingIdentity, setVerifyingIdentity] = useState(false);

  const errorMessage = localError || externalError;

  const handleResetAllFlows = async () => {
    setFullNameInput('');
    setAcceptedPrivacy(false);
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
      setLocalError('Nome não aceite.');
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
        const profile = await claimAliceIdentity(pendingIdentityUser, fullNameInput);
        setFullNameInput('');
        setAcceptedPrivacy(false);
        onAliceBound(profile);
      }
    } catch (err: unknown) {
      setLocalError(
        formatUserErrorMessage(err, 'Não foi possível validar a sua identidade. Tente novamente.')
      );
    } finally {
      setVerifyingIdentity(false);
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
                Acesso reservado apenas aos nomes autorizados.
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
              <span>Espaço Privado · Acesso Exclusivo</span>
            </div>

            <h1 className="font-editorial text-5xl sm:text-6xl font-semibold tracking-tight text-[#6B1D36] leading-[1.05]">
              VAMOS AMOR!
            </h1>

            <p className="font-editorial italic text-2xl sm:text-3xl text-[#23151B] leading-snug">
              “Existem momentos que merecem ser guardados para sempre.”
            </p>

            <p className="text-sm sm:text-base text-[#6E565F] leading-relaxed">
              Um refúgio íntimo e privado para partilhar fotografias, vídeos e palavras que o tempo não apaga.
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
        <span>Espaço Privado</span>
      </footer>
    </div>
  );
};
