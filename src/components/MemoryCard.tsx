import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Clock,
  Eye,
  Maximize2,
  Play,
  Trash2,
} from 'lucide-react';
import {
  ActiveReactionType,
  MemoryPost,
  PostReaction,
  PostViewRecord,
  UserProfile,
  normalizeReactionType,
} from '../types';
import {
  formatDateTimePt,
  formatRemainingHoursPt,
} from '../lib/dateUtils';
import { deleteMemoryPost, togglePostReaction } from '../lib/db';
import { PREMIUM_REACTIONS, ReactionBadgeIcon, ReactionBar } from './ReactionIcons';
import { DriveImage, DriveVideo } from './DriveMedia';

interface MemoryCardProps {
  post: MemoryPost;
  currentUser: UserProfile;
  authorProfile?: UserProfile;
  reactions: PostReaction[];
  viewRecord?: PostViewRecord;
  nowMs: number;
  showExpiryCountdown?: boolean;
  onOpenMemory: (post: MemoryPost) => void;
}

export const MemoryCard: React.FC<MemoryCardProps> = ({
  post,
  currentUser,
  authorProfile,
  reactions,
  viewRecord,
  nowMs,
  showExpiryCountdown = false,
  onOpenMemory,
}) => {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reacting, setReacting] = useState(false);

  const isAuthor = post.authorId === currentUser.userId;
  const createdMs = post.createdAt?.toMillis() ?? nowMs;
  const expiresMs = post.expiresAt?.toMillis() ?? createdMs + 24 * 60 * 60 * 1000;

  const isViewedByPartner = Boolean(post.partnerViewedAt || viewRecord?.viewedAt);
  const myReaction = reactions.find((r) => r.userId === currentUser.userId) || null;
  const partnerReaction = reactions.find((r) => r.userId !== currentUser.userId) || null;

  const myReactionType = myReaction ? normalizeReactionType(myReaction.reactionType) : null;
  const partnerReactionType = partnerReaction
    ? normalizeReactionType(partnerReaction.reactionType)
    : null;

  const avatarUrl = authorProfile?.photoURL || '';
  const initials = post.authorRole === 'oficio' ? 'OF' : 'AB';

  const handleReactionClick = async (reactionType: ActiveReactionType) => {
    if (reacting) return;
    setReacting(true);
    try {
      await togglePostReaction({
        post,
        user: currentUser,
        reactionType,
        existingReaction: myReaction,
      });
    } finally {
      setReacting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteMemoryPost(post);
    } finally {
      setDeleting(false);
      setConfirmingDelete(false);
    }
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="va-surface-card va-surface-card-interactive overflow-hidden"
    >
      {/* Header: Author & Clean Unboxed Metadata */}
      <div className="px-5 sm:px-6 pt-5 pb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          {avatarUrl ? (
            <DriveImage
              src={avatarUrl}
              alt={post.authorName}
              className="w-11 h-11 rounded-full object-cover border-2 shrink-0"
              style={{ borderColor: 'var(--va-gold)' }}
            />
          ) : (
            <div
              className="w-11 h-11 rounded-full border-2 flex items-center justify-center text-xs font-semibold shrink-0"
              style={{
                backgroundColor: 'var(--va-accent-soft)',
                borderColor: 'var(--va-gold)',
                color: 'var(--va-accent)',
              }}
            >
              {initials}
            </div>
          )}

          <div className="min-w-0">
            <p className="text-sm font-semibold truncate" style={{ color: 'var(--va-text)' }}>
              {post.authorName}
            </p>
            <div
              className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums mt-0.5"
              style={{ color: 'var(--va-text-muted)' }}
            >
              <span>{formatDateTimePt(createdMs)}</span>
              {showExpiryCountdown && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-medium" style={{ color: 'var(--va-accent)' }}>
                    <Clock className="w-3 h-3" />
                    <span>{formatRemainingHoursPt(expiresMs, nowMs)}</span>
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {isAuthor && !confirmingDelete && (
          <button
            type="button"
            onClick={() => setConfirmingDelete(true)}
            aria-label="Eliminar memória"
            title="Eliminar memória"
            className="min-h-[44px] min-w-[44px] rounded-xl hover:text-red-500 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            style={{ color: 'var(--va-text-muted)' }}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Delete Confirmation Bar */}
      {confirmingDelete && (
        <div
          className="mx-5 sm:mx-6 mb-4 p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--va-surface-soft)',
            borderColor: 'var(--va-border-strong)',
          }}
        >
          <p className="text-xs sm:text-sm font-medium" style={{ color: 'var(--va-accent)' }}>
            {post.storagePath?.startsWith('gdrive:')
              ? 'Tem a certeza que pretende apagar esta memória e o ficheiro no Google Drive permanentemente?'
              : 'Tem a certeza que pretende apagar esta memória permanentemente?'}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmingDelete(false)}
              disabled={deleting}
              className="min-h-[40px] px-4 rounded-xl border text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--va-surface)',
                borderColor: 'var(--va-border)',
                color: 'var(--va-text)',
              }}
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="min-h-[40px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-medium text-white cursor-pointer disabled:opacity-60"
            >
              {deleting ? 'A apagar...' : 'Confirmar'}
            </button>
          </div>
        </div>
      )}

      {/* Media Content (Photo or Video) */}
      {post.mediaType === 'image' && post.mediaURL && (
        <button
          type="button"
          onClick={() => onOpenMemory(post)}
          className="relative w-full block group cursor-pointer focus:outline-none overflow-hidden"
          style={{ backgroundColor: 'var(--va-surface-soft)' }}
        >
          <DriveImage
            src={post.mediaURL}
            storagePath={post.storagePath}
            alt={post.text || `Memória de ${post.authorName}`}
            className="w-full max-h-[540px] object-cover transition-transform duration-700 ease-out group-hover:scale-[1.015]"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <span className="absolute bottom-3.5 right-3.5 px-3.5 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white text-xs inline-flex items-center gap-1.5 opacity-90 group-hover:opacity-100 transition-opacity">
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Abrir memória</span>
          </span>
        </button>
      )}

      {post.mediaType === 'video' && post.mediaURL && (
        <div
          onClick={() => onOpenMemory(post)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenMemory(post);
            }
          }}
          className="relative w-full bg-[#12090D] cursor-pointer group focus:outline-none overflow-hidden"
        >
          <DriveVideo
            src={post.mediaURL}
            storagePath={post.storagePath}
            controls={false}
            preload="metadata"
            playsInline
            muted
            interactive={false}
            className="w-full max-h-[500px] object-cover opacity-90 group-hover:opacity-100 transition-opacity"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent flex items-center justify-center">
            <div
              className="w-16 h-16 rounded-full bg-white/95 flex items-center justify-center shadow-xl transition-transform duration-300 group-hover:scale-108"
              style={{ color: 'var(--va-accent)' }}
            >
              <Play className="w-7 h-7 fill-current ml-0.5" />
            </div>
          </div>
          <span className="absolute bottom-3.5 right-3.5 px-3.5 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white text-xs">
            Tocar para ver vídeo
          </span>
        </div>
      )}

      {/* Text Content (Caption or Text-Only Memory) */}
      {post.text && (
        <button
          type="button"
          onClick={() => onOpenMemory(post)}
          className={`w-full text-left block cursor-pointer focus:outline-none ${
            post.mediaType === 'none'
              ? 'px-6 sm:px-8 py-8 border-y'
              : 'px-5 sm:px-6 pt-4 pb-2'
          }`}
          style={
            post.mediaType === 'none'
              ? {
                  backgroundColor: 'var(--va-surface-soft)',
                  borderColor: 'var(--va-border)',
                }
              : undefined
          }
        >
          {post.mediaType === 'none' && (
            <span
              className="font-editorial block text-4xl leading-none mb-2 opacity-60 select-none"
              style={{ color: 'var(--va-gold)' }}
              aria-hidden="true"
            >
              “
            </span>
          )}
          <p
            className={
              post.mediaType === 'none'
                ? 'font-editorial text-2xl sm:text-3xl leading-snug whitespace-pre-wrap'
                : 'text-sm sm:text-base leading-relaxed whitespace-pre-wrap'
            }
            style={{ color: 'var(--va-text)' }}
          >
            {post.text}
          </p>
        </button>
      )}

      {/* Footer: Premium Reactions + Partner View Status */}
      <div
        className="px-5 sm:px-6 py-4 space-y-3 border-t mt-1"
        style={{ borderColor: 'var(--va-border)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ReactionBar
            myReactionType={myReactionType}
            partnerReactionType={partnerReactionType}
            disabled={reacting}
            size="sm"
            onSelect={handleReactionClick}
          />

          <button
            type="button"
            onClick={() => onOpenMemory(post)}
            className="min-h-[40px] px-3 text-xs font-medium hover:underline whitespace-nowrap cursor-pointer"
            style={{ color: 'var(--va-accent)' }}
          >
            Ver detalhes
          </button>
        </div>

        {/* Partner Reaction Summary + View Status */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs"
          style={{ color: 'var(--va-text-muted)' }}
        >
          <div className="flex items-center gap-1.5">
            {isAuthor ? (
              isViewedByPartner ? (
                <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--va-accent)' }}>
                  <Check className="w-3.5 h-3.5" />
                  <span>O seu parceiro viu a sua publicação. ❤️</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5" />
                  <span>Publicação ainda não visualizada</span>
                </span>
              )
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5" />
                <span>
                  {isViewedByPartner
                    ? 'Já visualizou esta memória'
                    : 'Ainda não aberta · Toque para abrir'}
                </span>
              </span>
            )}
          </div>

          {partnerReaction && partnerReactionType && (
            <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--va-text)' }}>
              <span>{partnerReaction.userName.split(' ')[0]} reagiu:</span>
              <ReactionBadgeIcon type={partnerReactionType} active={true} className="w-3.5 h-3.5" />
              <span>
                {PREMIUM_REACTIONS.find((r) => r.type === partnerReactionType)?.label}
              </span>
            </span>
          )}
        </div>
      </div>
    </motion.article>
  );
};
