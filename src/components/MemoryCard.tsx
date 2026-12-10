import React, { useState } from 'react';
import {
  Check,
  Clock,
  Eye,
  Maximize2,
  Play,
  Trash2,
} from 'lucide-react';
import {
  MemoryPost,
  PostReaction,
  PostViewRecord,
  ReactionType,
  UserProfile,
} from '../types';
import {
  formatDateTimePt,
  formatRemainingHoursPt,
} from '../lib/dateUtils';
import { deleteMemoryPost, togglePostReaction } from '../lib/db';

export const REACTION_OPTIONS: {
  type: ReactionType;
  emoji: string;
  label: string;
}[] = [
  { type: 'love', emoji: '❤️', label: 'Gostei' },
  { type: 'adore', emoji: '🥰', label: 'Amei' },
  { type: 'beautiful', emoji: '😍', label: 'Que lindo!' },
  { type: 'laugh', emoji: '😂', label: 'Ri muito' },
];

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
  const [mediaError, setMediaError] = useState(false);

  const isAuthor = post.authorId === currentUser.userId;
  const createdMs = post.createdAt?.toMillis() ?? nowMs;
  const expiresMs = post.expiresAt?.toMillis() ?? createdMs + 24 * 60 * 60 * 1000;

  const isViewedByPartner = Boolean(post.partnerViewedAt || viewRecord?.viewedAt);
  const myReaction = reactions.find((r) => r.userId === currentUser.userId) || null;
  const partnerReaction = reactions.find((r) => r.userId !== currentUser.userId) || null;

  const avatarUrl = authorProfile?.photoURL || '';
  const initials = post.authorRole === 'oficio' ? 'OF' : 'AB';

  const handleReactionClick = async (reactionType: ReactionType) => {
    if (reacting) return;
    setReacting(true);
    try {
      await togglePostReaction({
        postId: post.postId,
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
    <article className="bg-white border border-[#EFE4E7] rounded-3xl overflow-hidden transition-shadow hover:shadow-sm">
      {/* Header: Author & Clean Unboxed Metadata */}
      <div className="px-5 sm:px-6 pt-5 pb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={post.authorName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover border border-[#E6D5B8] shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-[#FAF1F3] border border-[#E6D5B8] flex items-center justify-center text-xs font-semibold text-[#6B1D36] shrink-0">
              {initials}
            </div>
          )}

          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#23151B] truncate">
              {post.authorName}
            </p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6E565F] tabular-nums">
              <span>{formatDateTimePt(createdMs)}</span>
              {showExpiryCountdown && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#842644]">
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
            className="min-h-[44px] min-w-[44px] rounded-xl text-[#6E565F] hover:text-red-700 hover:bg-[#FAF1F3] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Delete Confirmation Bar */}
      {confirmingDelete && (
        <div className="mx-5 sm:mx-6 mb-4 p-3.5 rounded-2xl bg-[#FAF1F3] border border-[#E7C6D0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-[#6B1D36] font-medium">
            Tem a certeza que pretende apagar esta memória permanentemente?
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmingDelete(false)}
              disabled={deleting}
              className="min-h-[40px] px-4 rounded-xl bg-white border border-[#E6D7DC] text-xs font-medium text-[#23151B] hover:bg-[#FDFBFA] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="min-h-[40px] px-4 rounded-xl bg-red-700 hover:bg-red-800 text-xs font-medium text-white cursor-pointer disabled:opacity-60"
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
          className="relative w-full block bg-[#FAF1F3] group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6B1D36]"
        >
          {!mediaError ? (
            <img
              src={post.mediaURL}
              alt={post.text || `Memória de ${post.authorName}`}
              referrerPolicy="no-referrer"
              onError={() => setMediaError(true)}
              className="w-full max-h-[520px] object-cover"
            />
          ) : (
            <div className="w-full h-64 flex items-center justify-center bg-gradient-to-br from-[#FAF1F3] to-[#F3DDE3] text-sm text-[#6E565F]">
              Fotografia guardada no Firebase Storage
            </div>
          )}
          <span className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-black/55 backdrop-blur-sm text-white text-xs inline-flex items-center gap-1.5 opacity-90 group-hover:opacity-100 transition-opacity">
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
          className="relative w-full bg-[#190C11] cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6B1D36]"
        >
          <video
            src={post.mediaURL}
            preload="metadata"
            playsInline
            muted
            className="w-full max-h-[500px] object-cover opacity-90 group-hover:opacity-100 transition-opacity"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent flex items-center justify-center">
            <div className="w-14 h-14 rounded-full bg-white/90 text-[#6B1D36] flex items-center justify-center shadow-lg transition-transform group-hover:scale-105">
              <Play className="w-6 h-6 fill-[#6B1D36] ml-0.5" />
            </div>
          </div>
          <span className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-black/60 backdrop-blur-sm text-white text-xs">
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
              ? 'px-6 sm:px-8 py-7 bg-gradient-to-b from-[#FAF1F3]/70 to-white border-y border-[#F2E4E8]'
              : 'px-5 sm:px-6 pt-4 pb-2'
          }`}
        >
          <p
            className={
              post.mediaType === 'none'
                ? 'font-editorial text-2xl sm:text-3xl text-[#23151B] leading-snug whitespace-pre-wrap'
                : 'text-sm sm:text-base text-[#23151B] leading-relaxed whitespace-pre-wrap'
            }
          >
            {post.text}
          </p>
        </button>
      )}

      {/* Footer: Reactions + Partner View Status */}
      <div className="px-5 sm:px-6 py-4 space-y-3 border-t border-[#F6ECEF] mt-2">
        {/* Reactions Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {REACTION_OPTIONS.map((opt) => {
              const isSelected = myReaction?.reactionType === opt.type;
              const partnerChose = partnerReaction?.reactionType === opt.type;
              const count = (isSelected ? 1 : 0) + (partnerChose ? 1 : 0);

              return (
                <button
                  key={opt.type}
                  type="button"
                  disabled={reacting}
                  onClick={() => handleReactionClick(opt.type)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer border ${
                    isSelected
                      ? 'bg-[#6B1D36] text-white border-[#6B1D36]'
                      : 'bg-[#FDFBFA] text-[#23151B] border-[#EFE4E7] hover:bg-[#FAF1F3]'
                  }`}
                >
                  <span aria-hidden="true">{opt.emoji}</span>
                  <span className="whitespace-nowrap">{opt.label}</span>
                  {count > 0 && (
                    <span className="tabular-nums opacity-85">· {count}</span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onOpenMemory(post)}
            className="min-h-[40px] px-3 text-xs font-medium text-[#6B1D36] hover:underline whitespace-nowrap cursor-pointer"
          >
            Ver detalhes
          </button>
        </div>

        {/* Partner Reaction Summary + View Status */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#6E565F]">
          <div className="flex items-center gap-1.5">
            {isAuthor ? (
              isViewedByPartner ? (
                <span className="inline-flex items-center gap-1.5 text-[#6B1D36] font-medium">
                  <Check className="w-3.5 h-3.5" />
                  <span>O seu parceiro viu a sua publicação. ❤️</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[#6E565F]">
                  <Eye className="w-3.5 h-3.5" />
                  <span>Publicação ainda não visualizada</span>
                </span>
              )
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[#6E565F]">
                <Eye className="w-3.5 h-3.5" />
                <span>
                  {isViewedByPartner
                    ? 'Já visualizou esta memória'
                    : 'Ainda não aberta · Toque para abrir'}
                </span>
              </span>
            )}
          </div>

          {partnerReaction && (
            <span className="text-[#6E565F]">
              {partnerReaction.userName.split(' ')[0]} reagiu{' '}
              {REACTION_OPTIONS.find((o) => o.type === partnerReaction.reactionType)?.emoji}
            </span>
          )}
        </div>
      </div>
    </article>
  );
};
