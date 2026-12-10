import React, { useEffect, useState } from 'react';
import { Check, Eye, Trash2, X } from 'lucide-react';
import {
  MemoryPost,
  PostReaction,
  PostViewRecord,
  ReactionType,
  UserProfile,
} from '../types';
import { formatDateTimePt } from '../lib/dateUtils';
import {
  deleteMemoryPost,
  markPostAsViewedByPartner,
  togglePostReaction,
} from '../lib/db';
import { REACTION_OPTIONS } from './MemoryCard';

interface MemoryDetailModalProps {
  post: MemoryPost;
  currentUser: UserProfile;
  reactions: PostReaction[];
  viewRecord?: PostViewRecord;
  onClose: () => void;
}

export const MemoryDetailModal: React.FC<MemoryDetailModalProps> = ({
  post,
  currentUser,
  reactions,
  viewRecord,
  onClose,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reacting, setReacting] = useState(false);

  const isAuthor = post.authorId === currentUser.userId;
  const createdMs = post.createdAt?.toMillis() ?? Date.now();
  const viewedMs =
    post.partnerViewedAt?.toMillis() ?? viewRecord?.viewedAt?.toMillis() ?? null;

  const myReaction = reactions.find((r) => r.userId === currentUser.userId) || null;
  const partnerReaction = reactions.find((r) => r.userId !== currentUser.userId) || null;

  // Mark as viewed ONLY when the partner actually opens this memory modal
  useEffect(() => {
    if (post.authorId !== currentUser.userId) {
      markPostAsViewedByPartner(post, currentUser).catch((err) => {
        console.warn('Erro ao registar visualização:', err);
      });
    }
  }, [post.postId, post.authorId, currentUser.userId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleReact = async (reactionType: ReactionType) => {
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

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteMemoryPost(post);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Visualizador de memória"
    >
      <div className="bg-white border border-[#EFE4E7] rounded-3xl w-full max-w-4xl overflow-hidden shadow-2xl my-auto">
        {/* Top Bar */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#F2E4E8] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#23151B] truncate">
              {post.authorName}
            </p>
            <p className="text-xs text-[#6E565F] tabular-nums">
              {formatDateTimePt(createdMs)}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAuthor && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Eliminar memória"
                className="min-h-[44px] min-w-[44px] rounded-xl text-[#6E565F] hover:text-red-700 hover:bg-[#FAF1F3] flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar visualizador"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-[#FAF1F3] text-[#23151B] hover:bg-[#F3DDE3] flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {confirmDelete && (
          <div className="mx-5 sm:mx-6 mt-4 p-4 rounded-2xl bg-[#FAF1F3] border border-[#E7C6D0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-[#6B1D36] font-medium">
              Eliminar esta memória permanentemente?
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[40px] px-4 rounded-xl bg-white border border-[#E6D7DC] text-xs font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="min-h-[40px] px-4 rounded-xl bg-red-700 text-white text-xs font-medium cursor-pointer"
              >
                {deleting ? 'A eliminar...' : 'Confirmar'}
              </button>
            </div>
          </div>
        )}

        {/* Fullscreen Media Body */}
        {post.mediaType === 'image' && post.mediaURL && (
          <div className="bg-[#140A0E] flex items-center justify-center max-h-[68vh]">
            <img
              src={post.mediaURL}
              alt={post.text || 'Memória'}
              referrerPolicy="no-referrer"
              className="max-h-[68vh] w-auto max-w-full object-contain"
            />
          </div>
        )}

        {post.mediaType === 'video' && post.mediaURL && (
          <div className="bg-black flex items-center justify-center max-h-[68vh]">
            <video
              src={post.mediaURL}
              controls
              autoPlay
              playsInline
              className="max-h-[68vh] w-full object-contain"
            />
          </div>
        )}

        {/* Text & Footer */}
        <div className="p-5 sm:p-6 space-y-5">
          {post.text && (
            <p
              className={
                post.mediaType === 'none'
                  ? 'font-editorial text-2xl sm:text-3xl text-[#23151B] leading-snug whitespace-pre-wrap'
                  : 'text-sm sm:text-base text-[#23151B] leading-relaxed whitespace-pre-wrap'
              }
            >
              {post.text}
            </p>
          )}

          {/* Reactions */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F2E4E8]">
            {REACTION_OPTIONS.map((opt) => {
              const isSelected = myReaction?.reactionType === opt.type;
              const partnerChose = partnerReaction?.reactionType === opt.type;
              const count = (isSelected ? 1 : 0) + (partnerChose ? 1 : 0);
              return (
                <button
                  key={opt.type}
                  type="button"
                  disabled={reacting}
                  onClick={() => handleReact(opt.type)}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#6B1D36] text-white border-[#6B1D36]'
                      : 'bg-[#FDFBFA] text-[#23151B] border-[#EFE4E7] hover:bg-[#FAF1F3]'
                  }`}
                >
                  <span>{opt.emoji}</span>
                  <span>{opt.label}</span>
                  {count > 0 && <span className="tabular-nums opacity-85">· {count}</span>}
                </button>
              );
            })}
          </div>

          {/* Partner View Confirmation */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E565F]">
            {isAuthor ? (
              viewedMs ? (
                <span className="inline-flex items-center gap-1.5 text-[#6B1D36] font-medium">
                  <Check className="w-4 h-4" />
                  <span>
                    O seu parceiro viu a sua publicação. ❤️ · {formatDateTimePt(viewedMs)}
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="w-4 h-4" />
                  <span>Publicação ainda não visualizada pelo parceiro</span>
                </span>
              )
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[#6B1D36] font-medium">
                <Check className="w-4 h-4" />
                <span>
                  Visualização confirmada{viewedMs ? ` · ${formatDateTimePt(viewedMs)}` : ''}
                </span>
              </span>
            )}

            {partnerReaction && (
              <span>
                {partnerReaction.userName} reagiu{' '}
                {REACTION_OPTIONS.find((o) => o.type === partnerReaction.reactionType)?.emoji}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
