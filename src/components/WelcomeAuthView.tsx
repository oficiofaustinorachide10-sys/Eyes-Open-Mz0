import React, { useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import { motion } from 'motion/react';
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

  if (pendingOficioProfile) {
    return (
      <div className="min-h-screen va-canvas flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="va-glass-card max-w-lg w-full p-8 sm:p-10 text-center space-y-6"
        >
          <div
            className="w-14 h-14 mx-auto rounded-full border flex items-center justify-center"
            style={{
              backgroundColor: 'var(--va-accent-soft)',
              borderColor: 'var(--va-gold)',
              color: 'var(--va-accent)',
            }}
          >
            <Heart className="w-6 h-6 fill-current" />
          </div>

          <div className="space-y-3">
            <p className="text-xs uppercase tracking-[0.22em] font-semibold" style={{ color: 'var(--va-gold)' }}>
              VAMOS AMOR!
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold" style={{ color: 'var(--va-text)' }}>
              Seja bem-vindo, Ofício! ❤️
            </h1>
            <p className="text-base leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
              O vosso espaço de memórias está à espera de novas histórias.
            </p>
          </div>

          <button
            type="button"
            onClick={onConfirmOficioWelcome}
            className="va-btn-primary w-full min-h-[48px] py-3.5 px-6 rounded-2xl text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Entrar no nosso espaço</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </motion.div>
      </div>
    );
  }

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
              onClick={handleResetAllFlows}
              className="min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              style={{ color: 'var(--va-text-muted)' }}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Trocar conta</span>
            </button>
          </div>

          <div className="space-y-2">
            <div
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em]"
              style={{ color: 'var(--va-gold)' }}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Identificação Obrigatória</span>
            </div>
            <h1 className="font-editorial text-3xl font-semibold" style={{ color: 'var(--va-text)' }}>
              Confirme quem está a entrar ❤️
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
              Conta Google sincronizada:{' '}
              <span className="font-medium" style={{ color: 'var(--va-text)' }}>
                {pendingIdentityUser.email}
              </span>.
              Preencha os campos obrigatórios para validar o seu acesso exclusivo.
            </p>
          </div>

          <form onSubmit={handleSubmitMandatoryIdentity} className="space-y-5">
            <div className="space-y-1.5">
              <label htmlFor="mandatory-full-name" className="block text-sm font-medium" style={{ color: 'var(--va-text)' }}>
                Nome completo <span style={{ color: 'var(--va-accent)' }}>*</span>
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
                className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border text-sm focus:outline-none"
                style={{
                  backgroundColor: 'var(--va-surface-soft)',
                  borderColor: 'var(--va-border)',
                  color: 'var(--va-text)',
                }}
              />
              <p className="text-xs" style={{ color: 'var(--va-text-muted)' }}>
                Acesso reservado apenas aos nomes autorizados.
              </p>
            </div>

            <label
              className="flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer"
              style={{
                backgroundColor: 'var(--va-surface-soft)',
                borderColor: 'var(--va-border)',
              }}
            >
              <input
                type="checkbox"
                required
                checked={acceptedPrivacy}
                onChange={(e) => {
                  setAcceptedPrivacy(e.target.checked);
                  if (localError) setLocalError(null);
                }}
                className="mt-0.5 h-4 w-4 rounded"
              />
              <span className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
                Confirmo que esta conta Google é pessoal e estou autorizado(a) a aceder ao espaço privado de VAMOS AMOR!. <span style={{ color: 'var(--va-accent)' }}>*</span>
              </span>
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
              disabled={verifyingIdentity}
              className="va-btn-primary w-full min-h-[48px] py-3.5 px-6 rounded-2xl disabled:opacity-60 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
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
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen va-canvas flex flex-col">
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-14 items-center">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="space-y-8 max-w-xl"
        >
          <div className="space-y-4">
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
              VAMOS AMOR!
            </h1>

            <p className="font-editorial italic text-2xl sm:text-3xl leading-snug" style={{ color: 'var(--va-text)' }}>
              “Existem momentos que merecem ser guardados para sempre.”
            </p>

            <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
              Um refúgio íntimo e privado para partilhar fotografias, vídeos e palavras que o tempo não apaga.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-4 rounded-2xl border text-sm leading-relaxed"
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
              type="button"
              disabled={loadingAuth}
              onClick={() => {
                setLocalError(null);
                onGoogleSignIn('onboarding');
              }}
              className="va-btn-primary w-full sm:w-auto sm:min-w-[300px] min-h-[48px] px-6 py-3.5 rounded-2xl disabled:opacity-60 text-sm font-medium inline-flex items-center justify-center gap-3 cursor-pointer"
            >
              {loadingAuth ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0">
                  <svg className="w-3.5 h-3.5" viewBox="0 0 48 48" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                </span>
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
                className="w-full sm:w-auto sm:min-w-[300px] min-h-[48px] px-6 py-3.5 rounded-2xl border text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors hover:opacity-90 cursor-pointer"
                style={{
                  backgroundColor: 'var(--va-surface-glass)',
                  borderColor: 'var(--va-border-strong)',
                  color: 'var(--va-text)',
                }}
              >
                <span className="whitespace-nowrap">Já tenho uma conta — Entrar</span>
              </button>
            </div>
          </div>

          <p className="text-xs pt-2" style={{ color: 'var(--va-text-muted)' }}>
            Acesso autenticado exclusivamente por Google Firebase e armazenamento privado no Google Drive · Sem criação de contas públicas.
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
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/60 via-black/20 to-transparent text-white"
            >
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
