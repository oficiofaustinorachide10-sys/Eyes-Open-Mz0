import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { NotificationRecord } from '../types';
import { ApprovalHandSvg, BrokenHeartSvg, Heart3DSvg } from './ReactionIcons';

interface ReactionCelebrationOverlayProps {
  notification: NotificationRecord | null;
  recipientFirstName: string;
  queueIndex: number;
  queueTotal: number;
  onComplete: (notificationId: string) => void;
  onOpenPost?: (postId: string) => void;
}

interface FloatingHeartConfig {
  id: number;
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftMidPx: number;
  driftEndPx: number;
  rotStartDeg: number;
  rotMidDeg: number;
  rotEndDeg: number;
  peakOpacity: number;
  color: string;
}

const HEART_COLORS = [
  '#FF4D6D',
  '#FB7185',
  '#E11D48',
  '#F43F5E',
  '#FDA4AF',
  '#E6B87A',
];

export const ReactionCelebrationOverlay: React.FC<ReactionCelebrationOverlayProps> = ({
  notification,
  recipientFirstName,
  queueIndex,
  queueTotal,
  onComplete,
  onOpenPost,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const reactionType = notification?.reactionType || 'love';
  const durationMs = reactionType === 'love' ? 10000 : 5000;
  const [fadingOut, setFadingOut] = useState(false);

  // Stabilize callback reference so parent re-renders never reset the exact 10s / 5s timers
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const hearts = useMemo<FloatingHeartConfig[]>(() => {
    const items: FloatingHeartConfig[] = [];
    for (let i = 0; i < 48; i++) {
      const seed = (i * 37 + 13) % 100;
      items.push({
        id: i,
        leftPct: ((i * 2.08 + (seed % 6)) % 95) + 2,
        sizePx: 16 + (i % 6) * 8,
        durationSec: 4.4 + (i % 5) * 0.9,
        delaySec: (i % 12) * 0.42,
        driftMidPx: (i % 2 === 0 ? 1 : -1) * (16 + (seed % 34)),
        driftEndPx: (i % 2 === 0 ? -1 : 1) * (14 + (seed % 28)),
        rotStartDeg: -18 + (i % 7) * 6,
        rotMidDeg: 15 - (i % 6) * 5,
        rotEndDeg: -16 + (i % 8) * 4,
        peakOpacity: 0.68 + (i % 4) * 0.08,
        color: HEART_COLORS[i % HEART_COLORS.length],
      });
    }
    return items;
  }, []);

  const particles = useMemo(() => {
    return Array.from({ length: 22 }, (_, i) => {
      const angle = (i / 22) * Math.PI * 2;
      const dist = 105 + (i % 4) * 38;
      return {
        id: i,
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist,
        size: 6 + (i % 3) * 4,
        delay: (i % 6) * 0.1,
      };
    });
  }, []);

  useEffect(() => {
    if (!notification) return;
    setFadingOut(false);

    const notificationId = notification.notificationId;
    const fadeTimer = setTimeout(() => {
      setFadingOut(true);
    }, Math.max(400, durationMs - 480));

    const finishTimer = setTimeout(() => {
      onCompleteRef.current(notificationId);
    }, durationMs);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(finishTimer);
    };
  }, [notification?.notificationId, durationMs]);

  if (!notification) return null;

  const isLove = reactionType === 'love';
  const isLike = reactionType === 'like';

  const headline = isLove
    ? `Olá, ${recipientFirstName}! ❤️`
    : isLike
    ? `Olá, ${recipientFirstName}! 👍`
    : `Olá, ${recipientFirstName}! 💔`;

  const subtitle = isLove
    ? 'O seu parceiro AMOU a sua publicação!'
    : isLike
    ? 'O seu parceiro GOSTOU da sua publicação!'
    : 'O seu parceiro NÃO GOSTOU da sua publicação.';

  return (
    <AnimatePresence>
      <motion.div
        key={notification.notificationId}
        initial={{ opacity: 0 }}
        animate={{ opacity: fadingOut ? 0 : 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.45 }}
        className="fixed inset-0 z-[100] flex items-center justify-center p-6 overflow-hidden select-none"
        style={{
          backgroundColor: isLove
            ? 'rgba(18, 6, 12, 0.86)'
            : isLike
            ? 'rgba(6, 18, 16, 0.86)'
            : 'rgba(20, 8, 13, 0.88)',
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
        }}
        role="dialog"
        aria-modal="true"
        aria-label={subtitle}
      >
        {/* Ambient center halo */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: isLove
              ? 'radial-gradient(circle at 50% 48%, rgba(225,29,72,0.36) 0%, rgba(197,155,87,0.14) 38%, transparent 72%)'
              : isLike
              ? 'radial-gradient(circle at 50% 48%, rgba(16,185,129,0.3) 0%, rgba(197,155,87,0.12) 40%, transparent 72%)'
              : 'radial-gradient(circle at 50% 48%, rgba(159,18,57,0.3) 0%, transparent 66%)',
          }}
          aria-hidden="true"
        />

        {/* 10s Rising Hearts Layer for AMEI */}
        {isLove && !prefersReducedMotion && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {hearts.map((h) => (
              <div
                key={h.id}
                style={
                  {
                    position: 'absolute',
                    left: `${h.leftPct}%`,
                    bottom: '-64px',
                    width: `${h.sizePx}px`,
                    height: `${h.sizePx}px`,
                    animation: `vaFloatHeart ${h.durationSec}s linear ${h.delaySec}s infinite`,
                    '--va-drift-mid': `${h.driftMidPx}px`,
                    '--va-drift-end': `${h.driftEndPx}px`,
                    '--va-rot-start': `${h.rotStartDeg}deg`,
                    '--va-rot-mid': `${h.rotMidDeg}deg`,
                    '--va-rot-end': `${h.rotEndDeg}deg`,
                    '--va-opacity-peak': `${h.peakOpacity}`,
                  } as React.CSSProperties
                }
              >
                <svg
                  viewBox="0 0 32 32"
                  className="w-full h-full drop-shadow-[0_6px_16px_rgba(225,29,72,0.5)]"
                >
                  <path
                    d="M16 28.2C16 28.2 4.2 20.6 4.2 11.7C4.2 7.5 7.4 4.4 11.3 4.4C13.6 4.4 15.1 5.6 16 7C16.9 5.6 18.4 4.4 20.7 4.4C24.6 4.4 27.8 7.5 27.8 11.7C27.8 20.6 16 28.2 16 28.2Z"
                    fill={h.color}
                  />
                </svg>
              </div>
            ))}
          </div>
        )}

        {/* Impact ring + radial particles for GOSTEI and NÃO GOSTEI */}
        {!isLove && !prefersReducedMotion && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
            <motion.div
              initial={{ scale: 0.4, opacity: 0.85 }}
              animate={{ scale: 2.35, opacity: 0 }}
              transition={{ duration: 1.35, ease: 'easeOut' }}
              className="absolute w-36 h-36 rounded-full border-2"
              style={{
                borderColor: isLike ? 'rgba(52, 211, 153, 0.55)' : 'rgba(244, 63, 94, 0.5)',
              }}
            />
            {particles.map((sp) => (
              <motion.div
                key={sp.id}
                initial={{ opacity: 0, x: 0, y: 0, scale: 0.25 }}
                animate={{
                  opacity: [0, 0.95, 0],
                  x: sp.x,
                  y: isLike ? sp.y : sp.y + 28,
                  scale: [0.3, 1.15, 0.4],
                }}
                transition={{
                  duration: 2.1,
                  delay: sp.delay,
                  repeat: 1,
                  repeatDelay: 0.35,
                  ease: 'easeOut',
                }}
                className="absolute rounded-full"
                style={{
                  width: sp.size,
                  height: sp.size,
                  backgroundColor: isLike
                    ? sp.id % 2 === 0
                      ? '#34D399'
                      : '#FCD34D'
                    : sp.id % 2 === 0
                    ? '#FB7185'
                    : '#E11D48',
                  boxShadow: isLike
                    ? '0 0 12px rgba(52, 211, 153, 0.72)'
                    : '0 0 10px rgba(244, 63, 94, 0.62)',
                }}
              />
            ))}
          </div>
        )}

        {/* Central Focal Stage */}
        <div className="relative z-10 max-w-xl w-full text-center space-y-6 px-4">
          <div className="flex justify-center">
            {isLove ? (
              <motion.div
                initial={{ scale: prefersReducedMotion ? 1 : 0.6, opacity: 0 }}
                animate={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : { scale: [0.96, 1.08, 1], opacity: 1 }
                }
                transition={{
                  duration: 1.4,
                  repeat: prefersReducedMotion ? 0 : Infinity,
                  repeatType: 'reverse',
                  ease: 'easeInOut',
                }}
                className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-rose-500/20 border border-rose-300/35 flex items-center justify-center shadow-[0_0_58px_rgba(244,63,94,0.58)]"
              >
                <Heart3DSvg active={true} className="w-16 h-16 sm:w-20 sm:h-20" />
              </motion.div>
            ) : isLike ? (
              <motion.div
                initial={{ scale: prefersReducedMotion ? 1 : 0.3, rotate: prefersReducedMotion ? 0 : -18, opacity: 0 }}
                animate={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : { scale: [0.3, 1.18, 1], rotate: [-18, 8, 0], opacity: 1 }
                }
                transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
                className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-emerald-500/20 border border-emerald-300/40 flex items-center justify-center shadow-[0_0_58px_rgba(52,211,153,0.48)]"
              >
                <ApprovalHandSvg active={true} className="w-16 h-16 sm:w-20 sm:h-20" />
              </motion.div>
            ) : (
              <motion.div
                initial={{ scale: prefersReducedMotion ? 1 : 0.45, opacity: 0 }}
                animate={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : { scale: [0.45, 1.15, 1], x: [0, -7, 7, -3, 0], opacity: 1 }
                }
                transition={{ duration: 0.85, ease: 'easeOut' }}
                className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-rose-900/40 border border-rose-300/30 flex items-center justify-center shadow-[0_0_48px_rgba(225,29,72,0.38)]"
              >
                <BrokenHeartSvg active={true} split={true} className="w-16 h-16 sm:w-20 sm:h-20" />
              </motion.div>
            )}
          </div>

          <motion.div
            initial={{ y: prefersReducedMotion ? 0 : 18, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.16, duration: 0.55 }}
            className="space-y-3"
          >
            <p className="text-xs uppercase tracking-[0.28em] text-[#F3D9A4] font-semibold">
              {notification.senderName}
            </p>
            <h2
              className="font-editorial text-4xl sm:text-5xl font-semibold text-white leading-tight"
              style={{
                textShadow: isLove
                  ? '0 0 32px rgba(251, 113, 133, 0.78)'
                  : isLike
                  ? '0 0 26px rgba(52, 211, 153, 0.6)'
                  : '0 0 24px rgba(244, 63, 94, 0.5)',
              }}
            >
              {headline}
            </h2>
            <p className="text-lg sm:text-2xl text-white/95 font-medium leading-relaxed">
              {subtitle}
            </p>
          </motion.div>

          {/* Timer progress & actions */}
          <div className="pt-4 space-y-4">
            <div className="w-48 h-1 mx-auto rounded-full bg-white/15 overflow-hidden">
              <motion.div
                key={`bar-${notification.notificationId}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: durationMs / 1000, ease: 'linear' }}
                style={{ transformOrigin: 'left center' }}
                className="h-full bg-white/85 rounded-full"
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {notification.postId && onOpenPost && (
                <button
                  type="button"
                  onClick={() => {
                    onCompleteRef.current(notification.notificationId);
                    onOpenPost(notification.postId!);
                  }}
                  className="min-h-[44px] px-5 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
                >
                  Ver publicação
                </button>
              )}
              <button
                type="button"
                onClick={() => onCompleteRef.current(notification.notificationId)}
                className="min-h-[44px] px-5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white/90 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                {queueTotal > 1 ? `Continuar (${queueIndex + 1}/${queueTotal})` : 'Continuar'}
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};
