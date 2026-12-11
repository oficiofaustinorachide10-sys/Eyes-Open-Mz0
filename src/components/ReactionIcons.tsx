import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ActiveReactionType, ReactionType, normalizeReactionType } from '../types';

export interface ReactionMeta {
  type: ActiveReactionType;
  label: string;
  accentColor: string;
}

export const PREMIUM_REACTIONS: ReactionMeta[] = [
  { type: 'love', label: 'AMEI', accentColor: '#E11D48' },
  { type: 'like', label: 'GOSTEI', accentColor: '#059669' },
  { type: 'dislike', label: 'NÃO GOSTEI', accentColor: '#9F1239' },
];

export const Heart3DSvg: React.FC<{ active?: boolean; className?: string }> = ({
  active = false,
  className = 'w-5 h-5',
}) => {
  const gradId = React.useId();
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={active ? '#FF6B8B' : '#FB7185'} />
          <stop offset="55%" stopColor="#E11D48" />
          <stop offset="100%" stopColor="#9F1239" />
        </linearGradient>
      </defs>
      <path
        d="M16 28.2C16 28.2 4.2 20.6 4.2 11.7C4.2 7.5 7.4 4.4 11.3 4.4C13.6 4.4 15.1 5.6 16 7C16.9 5.6 18.4 4.4 20.7 4.4C24.6 4.4 27.8 7.5 27.8 11.7C27.8 20.6 16 28.2 16 28.2Z"
        fill={active ? `url(#${gradId})` : 'none'}
        stroke={active ? '#FFFFFF' : `url(#${gradId})`}
        strokeWidth={active ? '1.3' : '2.1'}
        strokeLinejoin="round"
      />
      {active && (
        <path
          d="M9.3 9.2C8.2 10.1 7.8 11.6 8.2 12.9"
          stroke="rgba(255,255,255,0.78)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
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
        <linearGradient id={gradId} x1="5" y1="4" x2="27" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="55%" stopColor="#059669" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
      </defs>
      <path
        d="M10.4 14.2V26.2H6.4C5.4 26.2 4.6 25.4 4.6 24.4V16C4.6 15 5.4 14.2 6.4 14.2H10.4ZM10.4 14.2L14.5 5.8C15.1 4.6 16.8 4.4 17.7 5.4C18.3 6 18.5 6.9 18.2 7.8L16.7 12.2H24.3C26.1 12.2 27.4 13.8 27 15.6L25.2 23.8C24.9 25.2 23.7 26.2 22.3 26.2H10.4V14.2Z"
        fill={active ? `url(#${gradId})` : 'none'}
        stroke={active ? '#FFFFFF' : `url(#${gradId})`}
        strokeWidth={active ? '1.3' : '2'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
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
          <stop offset="0%" stopColor="#F43F5E" />
          <stop offset="100%" stopColor="#881337" />
        </linearGradient>
      </defs>
      <g transform={split ? 'translate(-1.3, 0) rotate(-4 12 16)' : undefined}>
        <path
          d="M15.4 27.6C15.4 27.6 4.2 20.4 4.2 11.7C4.2 7.6 7.4 4.5 11.2 4.5C13.3 4.5 14.9 5.5 15.8 6.8L13.5 12.3L16.8 15.6L14 21L15.4 27.6Z"
          fill={active ? `url(#${gradId})` : 'none'}
          stroke={active ? '#FFFFFF' : `url(#${gradId})`}
          strokeWidth={active ? '1.2' : '2'}
          strokeLinejoin="round"
        />
      </g>
      <g transform={split ? 'translate(1.3, 0) rotate(4 20 16)' : undefined}>
        <path
          d="M16.6 27.6L15.8 21.1L18.8 15.7L15.6 12.3L17.4 6.6C18.3 5.3 19.8 4.5 21.6 4.5C25.4 4.5 27.8 7.6 27.8 11.7C27.8 20.4 16.6 27.6 16.6 27.6Z"
          fill={active ? `url(#${gradId})` : 'none'}
          stroke={active ? '#FFFFFF' : `url(#${gradId})`}
          strokeWidth={active ? '1.2' : '2'}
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
  return <BrokenHeartSvg active={active} className={className} />;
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
    }, 650);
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
            whileHover={{ scale: 1.035 }}
            whileTap={{ scale: 0.94 }}
            onClick={() => triggerBurst(opt.type)}
            className={`relative overflow-visible rounded-2xl font-medium inline-flex items-center gap-2 border transition-all cursor-pointer select-none ${
              size === 'md' ? 'min-h-[46px] px-4 py-2 text-xs sm:text-sm' : 'min-h-[42px] px-3.5 py-1.5 text-xs'
            }`}
            style={{
              backgroundColor: isSelected ? opt.accentColor : 'var(--va-surface-soft)',
              borderColor: isSelected ? opt.accentColor : 'var(--va-border)',
              color: isSelected ? '#FFFFFF' : 'var(--va-text)',
              boxShadow: isSelected
                ? `0 8px 20px -8px ${opt.accentColor}99`
                : 'none',
            }}
          >
            {/* Floating mini hearts around AMEI on hover or tap */}
            <AnimatePresence>
              {isHoveringLove && (
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="pointer-events-none absolute -top-3 left-3 flex gap-1.5"
                  aria-hidden="true"
                >
                  {[
                    { x: -6, y: -12, delay: 0 },
                    { x: 6, y: -16, delay: 0.08 },
                    { x: 16, y: -10, delay: 0.14 },
                  ].map((p, idx) => (
                    <motion.span
                      key={idx}
                      initial={{ opacity: 0, y: 4, scale: 0.5 }}
                      animate={{ opacity: [0, 1, 0], y: p.y, x: p.x, scale: [0.6, 1, 0.7] }}
                      transition={{ duration: 0.85, delay: p.delay, repeat: isBursting ? 0 : Infinity, repeatDelay: 0.6 }}
                      className="text-[10px] text-rose-500"
                    >
                      ♥
                    </motion.span>
                  ))}
                </motion.span>
              )}
            </AnimatePresence>

            {/* Luminous burst ring for GOSTEI */}
            <AnimatePresence>
              {isBursting && opt.type === 'like' && (
                <motion.span
                  initial={{ opacity: 0.75, scale: 0.7 }}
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
                  initial={{ opacity: 0.65, scale: 0.85 }}
                  animate={{ opacity: 0, scale: 1.3 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.45 }}
                  className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-rose-700/60"
                  aria-hidden="true"
                />
              )}
            </AnimatePresence>

            <motion.span
              animate={
                isBursting
                  ? opt.type === 'love'
                    ? { scale: [1, 1.34, 1] }
                    : opt.type === 'like'
                    ? { scale: [1, 1.28, 1], rotate: [0, -14, 0] }
                    : { scale: [1, 1.18, 0.94, 1], x: [0, -2, 2, 0] }
                  : hoveredType === 'love' && opt.type === 'love'
                  ? { scale: [1, 1.14, 1] }
                  : { scale: 1 }
              }
              transition={{ duration: 0.45 }}
              className="inline-flex items-center justify-center"
            >
              {opt.type === 'love' && <Heart3DSvg active={isSelected} className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />}
              {opt.type === 'like' && <ApprovalHandSvg active={isSelected} className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />}
              {opt.type === 'dislike' && (
                <BrokenHeartSvg
                  active={isSelected}
                  split={isSelected || isBursting}
                  className="w-4 h-4 sm:w-[18px] sm:h-[18px]"
                />
              )}
            </motion.span>

            <span className="tracking-wide whitespace-nowrap">{opt.label}</span>
            {count > 0 && (
              <span
                className="tabular-nums text-[11px] font-semibold px-1.5 py-0.5 rounded-full"
                style={{
                  backgroundColor: isSelected ? 'rgba(255,255,255,0.2)' : 'var(--va-surface)',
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
