import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ActiveReactionType, ReactionType, normalizeReactionType } from '../types';

export interface ReactionMeta {
  type: ActiveReactionType;
  label: string;
  accentColor: string;
  glowColor: string;
}

export const PREMIUM_REACTIONS: ReactionMeta[] = [
  { type: 'love', label: 'AMEI', accentColor: '#E11D48', glowColor: 'rgba(225, 29, 72, 0.42)' },
  { type: 'like', label: 'GOSTEI', accentColor: '#059669', glowColor: 'rgba(5, 150, 105, 0.38)' },
  { type: 'dislike', label: 'NÃO GOSTEI', accentColor: '#9F1239', glowColor: 'rgba(159, 18, 57, 0.38)' },
];

export const Heart3DSvg: React.FC<{ active?: boolean; className?: string }> = ({
  active = false,
  className = 'w-5 h-5',
}) => {
  const gradId = React.useId();
  const shineId = React.useId();
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="5" y1="4" x2="27" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={active ? '#FF7597' : '#FB7185'} />
          <stop offset="48%" stopColor="#E11D48" />
          <stop offset="100%" stopColor="#881337" />
        </linearGradient>
        <radialGradient id={shineId} cx="35%" cy="28%" r="48%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.68)" />
          <stop offset="55%" stopColor="rgba(255,255,255,0.12)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0)" />
        </radialGradient>
      </defs>
      <path
        d="M16 28.4C16 28.4 4.1 20.7 4.1 11.7C4.1 7.4 7.4 4.3 11.3 4.3C13.6 4.3 15.1 5.5 16 7C16.9 5.5 18.4 4.3 20.7 4.3C24.6 4.3 27.9 7.4 27.9 11.7C27.9 20.7 16 28.4 16 28.4Z"
        fill={active ? `url(#${gradId})` : 'rgba(225, 29, 72, 0.08)'}
        stroke={active ? 'rgba(255,255,255,0.88)' : `url(#${gradId})`}
        strokeWidth={active ? '1.15' : '2'}
        strokeLinejoin="round"
      />
      {active && (
        <>
          <path
            d="M16 28.4C16 28.4 4.1 20.7 4.1 11.7C4.1 7.4 7.4 4.3 11.3 4.3C13.6 4.3 15.1 5.5 16 7C16.9 5.5 18.4 4.3 20.7 4.3C24.6 4.3 27.9 7.4 27.9 11.7C27.9 20.7 16 28.4 16 28.4Z"
            fill={`url(#${shineId})`}
          />
          <path
            d="M9.1 9.1C8.1 10 7.7 11.4 8.1 12.7"
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
};

export const ApprovalHandSvg: React.FC<{ active?: boolean; className?: string }> = ({
  active = false,
  className = 'w-5 h-5',
}) => {
  const gradId = React.useId();
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="5" y1="4" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="48%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
      </defs>
      <path
        d="M10.4 14.1V26.3H6.3C5.3 26.3 4.5 25.5 4.5 24.5V15.9C4.5 14.9 5.3 14.1 6.3 14.1H10.4ZM10.4 14.1L14.6 5.6C15.2 4.4 16.9 4.2 17.8 5.2C18.4 5.9 18.6 6.8 18.3 7.7L16.8 12.1H24.4C26.2 12.1 27.5 13.7 27.1 15.5L25.3 23.8C25 25.3 23.8 26.3 22.3 26.3H10.4V14.1Z"
        fill={active ? `url(#${gradId})` : 'rgba(16, 185, 129, 0.08)'}
        stroke={active ? 'rgba(255,255,255,0.9)' : `url(#${gradId})`}
        strokeWidth={active ? '1.2' : '2'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {active && (
        <path
          d="M7.5 17.5V23.2"
          stroke="rgba(255,255,255,0.75)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};

export const BrokenHeartSvg: React.FC<{ active?: boolean; split?: boolean; className?: string }> = ({
  active = false,
  split = false,
  className = 'w-5 h-5',
}) => {
  const gradId = React.useId();
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="4" y1="5" x2="28" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="52%" stopColor="#E11D48" />
          <stop offset="100%" stopColor="#881337" />
        </linearGradient>
      </defs>
      <g transform={split ? 'translate(-1.6, 0.3) rotate(-6 12 16)' : undefined}>
        <path
          d="M15.4 27.7C15.4 27.7 4.2 20.5 4.2 11.7C4.2 7.5 7.4 4.4 11.2 4.4C13.3 4.4 14.9 5.4 15.8 6.7L13.4 12.3L16.7 15.6L13.9 21.1L15.4 27.7Z"
          fill={active ? `url(#${gradId})` : 'rgba(159, 18, 57, 0.08)'}
          stroke={active ? 'rgba(255,255,255,0.88)' : `url(#${gradId})`}
          strokeWidth={active ? '1.15' : '2'}
          strokeLinejoin="round"
        />
      </g>
      <g transform={split ? 'translate(1.6, 0.3) rotate(6 20 16)' : undefined}>
        <path
          d="M16.6 27.7L15.8 21.1L18.9 15.6L15.6 12.2L17.4 6.5C18.3 5.2 19.8 4.4 21.6 4.4C25.4 4.4 27.8 7.5 27.8 11.7C27.8 20.5 16.6 27.7 16.6 27.7Z"
          fill={active ? `url(#${gradId})` : 'rgba(159, 18, 57, 0.08)'}
          stroke={active ? 'rgba(255,255,255,0.88)' : `url(#${gradId})`}
          strokeWidth={active ? '1.15' : '2'}
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
};

export const ReactionBadgeIcon: React.FC<{
  type: ReactionType;
  active?: boolean;
  className?: string;
}> = ({ type, active = true, className = 'w-4 h-4' }) => {
  const norm = normalizeReactionType(type);
  if (norm === 'love') return <Heart3DSvg active={active} className={className} />;
  if (norm === 'like') return <ApprovalHandSvg active={active} className={className} />;
  return <BrokenHeartSvg active={active} split={true} className={className} />;
};

interface ReactionBarProps {
  myReactionType: ActiveReactionType | null;
  partnerReactionType: ActiveReactionType | null;
  disabled?: boolean;
  size?: 'sm' | 'md';
  onSelect: (type: ActiveReactionType) => void;
}

export const ReactionBar: React.FC<ReactionBarProps> = ({
  myReactionType,
  partnerReactionType,
  disabled = false,
  size = 'sm',
  onSelect,
}) => {
  const [hoveredType, setHoveredType] = useState<ActiveReactionType | null>(null);
  const [burstType, setBurstType] = useState<ActiveReactionType | null>(null);

  const triggerBurst = (type: ActiveReactionType) => {
    setBurstType(type);
    setTimeout(() => {
      setBurstType((prev) => (prev === type ? null : prev));
    }, 700);
    onSelect(type);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {PREMIUM_REACTIONS.map((opt) => {
        const isSelected = myReactionType === opt.type;
        const partnerSelected = partnerReactionType === opt.type;
        const count = (isSelected ? 1 : 0) + (partnerSelected ? 1 : 0);
        const isBursting = burstType === opt.type;
        const isHoveringLove = opt.type === 'love' && (hoveredType === 'love' || isBursting);

        return (
          <motion.button
            key={opt.type}
            type="button"
            disabled={disabled}
            onMouseEnter={() => setHoveredType(opt.type)}
            onMouseLeave={() => setHoveredType(null)}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.94 }}
            onClick={() => triggerBurst(opt.type)}
            aria-pressed={isSelected}
            className={`relative overflow-visible rounded-2xl font-medium inline-flex items-center gap-2 border transition-all cursor-pointer select-none ${
              size === 'md' ? 'min-h-[46px] px-4 py-2 text-xs sm:text-sm' : 'min-h-[44px] px-3.5 py-2 text-xs'
            }`}
            style={{
              backgroundColor: isSelected ? opt.accentColor : 'var(--va-surface-soft)',
              borderColor: isSelected ? opt.accentColor : 'var(--va-border)',
              color: isSelected ? '#FFFFFF' : 'var(--va-text)',
              boxShadow: isSelected ? `0 10px 22px -8px ${opt.glowColor}` : 'none',
            }}
          >
            {/* Floating mini hearts around AMEI on hover or tap */}
            <AnimatePresence>
              {isHoveringLove && (
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="pointer-events-none absolute -top-3.5 left-3 flex gap-1.5"
                  aria-hidden="true"
                >
                  {[
                    { x: -7, y: -12, delay: 0, size: 10 },
                    { x: 5, y: -17, delay: 0.08, size: 12 },
                    { x: 17, y: -11, delay: 0.14, size: 9 },
                  ].map((p, idx) => (
                    <motion.span
                      key={idx}
                      initial={{ opacity: 0, y: 4, scale: 0.5 }}
                      animate={{ opacity: [0, 1, 0], y: p.y, x: p.x, scale: [0.6, 1.05, 0.7] }}
                      transition={{
                        duration: 0.9,
                        delay: p.delay,
                        repeat: isBursting ? 0 : Infinity,
                        repeatDelay: 0.55,
                      }}
                      className="inline-block"
                    >
                      <svg width={p.size} height={p.size} viewBox="0 0 24 24" fill="#F43F5E">
                        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                      </svg>
                    </motion.span>
                  ))}
                </motion.span>
              )}
            </AnimatePresence>

            {/* Luminous burst ring for GOSTEI */}
            <AnimatePresence>
              {isBursting && opt.type === 'like' && (
                <motion.span
                  initial={{ opacity: 0.85, scale: 0.75 }}
                  animate={{ opacity: 0, scale: 1.45 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.55 }}
                  className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-emerald-400"
                  aria-hidden="true"
                />
              )}
            </AnimatePresence>

            {/* Subtle impact ripple for NÃO GOSTEI */}
            <AnimatePresence>
              {isBursting && opt.type === 'dislike' && (
                <motion.span
                  initial={{ opacity: 0.75, scale: 0.85 }}
                  animate={{ opacity: 0, scale: 1.32 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.45 }}
                  className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-rose-500/70"
                  aria-hidden="true"
                />
              )}
            </AnimatePresence>

            <motion.span
              animate={
                isBursting
                  ? opt.type === 'love'
                    ? { scale: [1, 1.36, 0.96, 1.08, 1] }
                    : opt.type === 'like'
                    ? { scale: [1, 1.28, 1], rotate: [0, -14, 4, 0] }
                    : { scale: [1, 1.2, 0.94, 1], x: [0, -3, 3, -1, 0] }
                  : hoveredType === 'love' && opt.type === 'love'
                  ? { scale: [1, 1.15, 1] }
                  : { scale: 1 }
              }
              transition={{ duration: 0.48 }}
              className="inline-flex items-center justify-center"
            >
              {opt.type === 'love' && (
                <Heart3DSvg active={isSelected} className="w-[18px] h-[18px]" />
              )}
              {opt.type === 'like' && (
                <ApprovalHandSvg active={isSelected} className="w-[18px] h-[18px]" />
              )}
              {opt.type === 'dislike' && (
                <BrokenHeartSvg
                  active={isSelected}
                  split={isSelected || isBursting}
                  className="w-[18px] h-[18px]"
                />
              )}
            </motion.span>

            <span className="tracking-wide whitespace-nowrap">{opt.label}</span>
            {count > 0 && (
              <span
                className="tabular-nums text-[11px] font-semibold px-1.5 py-0.5 rounded-full leading-none"
                style={{
                  backgroundColor: isSelected ? 'rgba(255,255,255,0.24)' : 'var(--va-surface)',
                }}
              >
                {count}
              </span>
            )}
          </motion.button>
        );
      })}
    </div>
  );
};
