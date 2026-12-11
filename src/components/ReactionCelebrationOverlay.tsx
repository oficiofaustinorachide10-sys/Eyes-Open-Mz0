import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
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
  const reactionType = notification?.reactionType || 'love';
  const durationMs = reactionType === 'love' ? 10000 : 5000;
  const [fadingOut, setFadingOut] = useState(false);

  const hearts = useMemo<FloatingHeartConfig[]>(() => {
    const items: FloatingHeartConfig[] = [];
    for (let i = 0; i < 42; i++) {
      const seed = (i * 37 + 13) % 100;
      items.push({
        id: i,
        leftPct: (i * 2.38 + (seed % 5)) % 96 + 2,
        sizePx: 18 + (i % 6) * 8,
        durationSec: 4.8 + (i % 5) * 0.95,
        delaySec: (i % 10) * 0.45,
        driftMidPx: ((i % 2 === 0 ? 1 : -1) * (16 + (seed % 32))),
        driftEndPx: ((i % 2 === 0 ? -1 : 1) * (14 + (seed % 26))),
        rotStartDeg: -16 + (i % 7) * 5,
        rotMidDeg: 14 - (i % 6) * 5,
        rotEndDeg: -18 + (i % 8) * 4,
        peakOpacity: 0.65 + (i % 4) * 0.08,
        color: HEART_COLORS[i % HEART_COLORS.length],
      });
    }
    return items;
  }, []);

  const sparkles = useMemo(() => {
    return Array.from({ length: 18 }, (_, i) => {
      const angle = (i / 18) * Math.PI * 2;
      const dist = 95 + (i % 3) * 42;
      return {
        id: i,
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist,
        size: 6 + (i % 3) * 4,
        delay: (i % 5) * 0.12,
      };
    });
  }, []);

  useEffect(() => {
    if (!notification) return;
    setFadingOut(false);

    const fadeTimer = setTimeout(() => {
      setFadingOut(true);
    }, Math.max(400, durationMs - 450));

    const finishTimer = setTimeout(() => {
      onComplete(notification.notificationId);
    }, durationMs);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(finishTimer);
    };
  }, [notification?.notificationId, durationMs, onComplete]);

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
            ? 'rgba(18, 6, 12, 0.84)'
            : isLike
            ? 'rgba(6, 18, 16, 0.84)'
            : 'rgba(20, 8, 13, 0.86)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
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
              ? 'radial-gradient(circle at 50% 48%, rgba(225,29,72,0.34) 0%, rgba(197,155,87,0.12) 38%, transparent 70%)'
              : isLike
              ? 'radial-gradient(circle at 50% 48%, rgba(16,185,129,0.28) 0%, rgba(197,155,87,0.1) 40%, transparent 70%)'
              : 'radial-gradient(circle at 50% 48%, rgba(159,18,57,0.28) 0%, transparent 65%)',
          }}
          aria-hidden="true"
        />

        {/* 10s Rising Hearts Layer for AMEI */}
        {isLove && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {hearts.map((h) => (
              <div
                key={h.id}
                style={
                  {
                    position: 'absolute',
                    left: `${h.leftPct}%`,
                    bottom: '-60px',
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
                <svg viewBox="0 0 32 32" className="w-full h-full drop-shadow-[0_6px_14px_rgba(225,29,72,0.45)]">
                  <path
                    d="M16 28.2C16 28.2 4.2 20.6 4.2 11.7C4.2 7.5 7.4 4.4 11.3 4.4C13.6 4.4 15.1 5.6 16 7C16.9 5.6 18.4 4.4 20.7 4.4C24.6 4.4 27.8 7.5 27.8 11.7C27.8 20.6 16 28.2 16 28.2Z"
                    fill={h.color}
                  />
                </svg>
              </div>
            ))}
          </div>
        )}

        {/* Luminous burst particles for GOSTEI and NÃO GOSTEI */}
        {!isLove && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
            {sparkles.map((sp) => (
              <motion.div
                key={sp.id}
                initial={{ opacity: 0, x: 0, y: 0, scale: 0.2 }}
                animate={{
                  opacity: [0, 0.95, 0],
                  x: sp.x,
                  y: sp.y,
                  scale: [0.3, 1.15, 0.4],
                }}
                transition={{
                  duration: 2.2,
                  delay: sp.delay,
                  repeat: 1,
                  repeatDelay: 0.4,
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
                    ? '0 0 12px rgba(52, 211, 153, 0.7)'
                    : '0 0 10px rgba(244, 63, 94, 0.6)',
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
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: [0.95, 1.08, 1], opacity: 1 }}
                transition={{ duration: 1.4, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }}
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-rose-500/20 border border-rose-300/35 flex items-center justify-center shadow-[0_0_50px_rgba(244,63,94,0.55)]"
              >
                <Heart3DSvg active={true} className="w-14 h-14 sm:w-16 sm:h-16" />
              </motion.div>
            ) : isLike ? (
              <motion.div
                initial={{ scale: 0.3, rotate: -18, opacity: 0 }}
                animate={{ scale: [0.3, 1.15, 1], rotate: [-18, 8, 0], opacity: 1 }}
                transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-emerald-500/20 border border-emerald-300/40 flex items-center justify-center shadow-[0_0_55px_rgba(52,211,153,0.45)]"
              >
                <ApprovalHandSvg active={true} className="w-16 h-16 sm:w-20 sm:h-20" />
              </motion.div>
            ) : (
              <motion.div
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: [0.4, 1.12, 1], x: [0, -6, 6, -3, 0], opacity: 1 }}
                transition={{ duration: 0.85, ease: 'easeOut' }}
                className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-rose-900/35 border border-rose-300/30 flex items-center justify-center shadow-[0_0_45px_rgba(225,29,72,0.35)]"
              >
                <BrokenHeartSvg active={true} split={true} className="w-16 h-16 sm:w-20 sm:h-20" />
              </motion.div>
            )}
          </div>

          <motion.div
            initial={{ y: 18, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.18, duration: 0.55 }}
            className="space-y-3"
          >
            <p className="text-xs uppercase tracking-[0.28em] text-[#F3D9A4] font-semibold">
              {notification.senderName}
            </p>
            <h2
              className="font-editorial text-4xl sm:text-5xl font-semibold text-white leading-tight"
              style={{
                textShadow: isLove
                  ? '0 0 28px rgba(251, 113, 133, 0.7)'
                  : isLike
                  ? '0 0 24px rgba(52, 211, 153, 0.55)'
                  : '0 0 22px rgba(244, 63, 94, 0.45)',
              }}
            >
              {headline}
            </h2>
            <p className="text-lg sm:text-2xl text-white/95 font-medium leading-relaxed">
              {subtitle}
            </p>
          </motion.div>

          {/* Subtle timer progress + action controls */}
          <div className="pt-4 space-y-4">
            <div className="w-48 h-1 mx-auto rounded-full bg-white/15 overflow-hidden">
              <motion.div
                key={`bar-${notification.notificationId}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: durationMs / 1000, ease: 'linear' }}
                style={{ transformOrigin: 'left center' }}
                className="h-full bg-white/80 rounded-full"
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {notification.postId && onOpenPost && (
                <button
                  type="button"
                  onClick={() => {
                    onComplete(notification.notificationId);
                    onOpenPost(notification.postId!);
                  }}
                  className="min-h-[42px] px-5 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                >
                  Ver publicação
                </button>
              )}
              <button
                type="button"
                onClick={() => onComplete(notification.notificationId)}
                className="min-h-[42px] px-5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white/85 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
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
