import React, { useEffect, useState } from 'react';
import { Check, Eye, Trash2, X } from 'lucide-react';
import {
  ActiveReactionType,
  MemoryPost,
  PostReaction,
  PostViewRecord,
  UserProfile,
  normalizeReactionType,
} from '../types';
import { formatDateTimePt } from '../lib/dateUtils';
import {
  deleteMemoryPost,
  markPostAsViewedByPartner,
  togglePostReaction,
} from '../lib/db';
import { PREMIUM_REACTIONS, ReactionBadgeIcon, ReactionBar } from './ReactionIcons';
import { DriveImage, DriveVideo } from './DriveMedia';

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

  const myReactionType = myReaction ? normalizeReactionType(myReaction.reactionType) : null;
  const partnerReactionType = partnerReaction
    ? normalizeReactionType(partnerReaction.reactionType)
    : null;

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

  const handleReact = async (reactionType: ActiveReactionType) => {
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
      onClick={(e) => {
        if (e.target === e.currentTarget && !confirmDelete && !deleting) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Visualizador de memória"
    >
      <div className="va-surface-card w-full max-w-4xl overflow-hidden shadow-2xl my-auto">
        {/* Top Bar */}
        <div
          className="px-5 sm:px-6 py-4 border-b flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--va-border)' }}
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate" style={{ color: 'var(--va-text)' }}>
              {post.authorName}
            </p>
            <p className="text-xs tabular-nums" style={{ color: 'var(--va-text-muted)' }}>
              {formatDateTimePt(createdMs)}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAuthor && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Eliminar memória"
                className="min-h-[44px] min-w-[44px] rounded-xl hover:text-red-500 flex items-center justify-center cursor-pointer"
                style={{ color: 'var(--va-text-muted)' }}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar visualizador"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{
                backgroundColor: 'var(--va-surface-soft)',
                color: 'var(--va-text)',
              }}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {confirmDelete && (
          <div
            className="mx-5 sm:mx-6 mt-4 p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{
              backgroundColor: 'var(--va-surface-soft)',
              borderColor: 'var(--va-border-strong)',
            }}
          >
            <p className="text-sm font-medium" style={{ color: 'var(--va-accent)' }}>
              {post.storagePath?.startsWith('gdrive:')
                ? 'Eliminar esta memória e o ficheiro no Google Drive permanentemente?'
                : 'Eliminar esta memória permanentemente?'}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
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
                disabled={deleting}
                onClick={handleDelete}
                className="min-h-[40px] px-4 rounded-xl bg-red-600 text-white text-xs font-medium cursor-pointer"
              >
                {deleting ? 'A eliminar...' : 'Confirmar'}
              </button>
            </div>
          </div>
        )}

        {/* Fullscreen Media Body */}
        {post.mediaType === 'image' && post.mediaURL && (
          <div className="bg-[#11080C] flex items-center justify-center max-h-[68vh]">
            <DriveImage
              src={post.mediaURL}
              storagePath={post.storagePath}
              alt={post.text || 'Memória'}
              className="max-h-[68vh] w-auto max-w-full object-contain"
            />
          </div>
        )}

        {post.mediaType === 'video' && post.mediaURL && (
          <div className="bg-black flex items-center justify-center max-h-[68vh]">
            <DriveVideo
              src={post.mediaURL}
              storagePath={post.storagePath}
              controls
              autoPlay
              playsInline
              interactive={true}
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
                  ? 'font-editorial text-2xl sm:text-3xl leading-snug whitespace-pre-wrap'
                  : 'text-sm sm:text-base leading-relaxed whitespace-pre-wrap'
              }
              style={{ color: 'var(--va-text)' }}
            >
              {post.text}
            </p>
          )}

          <div className="pt-3 border-t" style={{ borderColor: 'var(--va-border)' }}>
            <ReactionBar
              myReactionType={myReactionType}
              partnerReactionType={partnerReactionType}
              disabled={reacting}
              size="md"
              onSelect={handleReact}
            />
          </div>

          {/* Partner View Confirmation */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ color: 'var(--va-text-muted)' }}
          >
            {isAuthor ? (
              viewedMs ? (
                <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--va-accent)' }}>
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
              <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--va-accent)' }}>
                <Check className="w-4 h-4" />
                <span>
                  Visualização confirmada{viewedMs ? ` · ${formatDateTimePt(viewedMs)}` : ''}
                </span>
              </span>
            )}

            {partnerReaction && partnerReactionType && (
              <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--va-text)' }}>
                <span>{partnerReaction.userName} reagiu:</span>
                <ReactionBadgeIcon type={partnerReactionType} active={true} className="w-4 h-4" />
                <span>
                  {PREMIUM_REACTIONS.find((r) => r.type === partnerReactionType)?.label}
                </span>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
