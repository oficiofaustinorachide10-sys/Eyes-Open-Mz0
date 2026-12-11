import React, { useMemo } from 'react';
import { Camera, FileText, Heart, Video } from 'lucide-react';
import { MemoryPost, PostReaction, normalizeReactionType } from '../types';
import { ApprovalHandSvg, BrokenHeartSvg, Heart3DSvg } from './ReactionIcons';

interface StatsViewProps {
  posts: MemoryPost[];
  reactions: PostReaction[];
  nowMs: number;
}

export const StatsView: React.FC<StatsViewProps> = ({ posts, reactions, nowMs }) => {
  const stats = useMemo(() => {
    const uniqueById = new Map<string, MemoryPost>();
    posts.forEach((p) => {
      if (p.postId && !uniqueById.has(p.postId)) {
        uniqueById.set(p.postId, p);
      }
    });

    const uniquePosts = Array.from(uniqueById.values());
    let oficioTotal = 0;
    let aliceTotal = 0;
    let photoCount = 0;
    let videoCount = 0;
    let textCount = 0;
    let active24hCount = 0;
    let archivedCount = 0;

    uniquePosts.forEach((p) => {
      if (p.authorRole === 'oficio') oficioTotal += 1;
      if (p.authorRole === 'alice') aliceTotal += 1;

      if (p.mediaType === 'image') photoCount += 1;
      else if (p.mediaType === 'video') videoCount += 1;
      else textCount += 1;

      const exp = p.expiresAt?.toMillis();
      const isArchived = p.archived || (typeof exp === 'number' && exp <= nowMs);
      if (isArchived) archivedCount += 1;
      else active24hCount += 1;
    });

    let loveCount = 0;
    let likeCount = 0;
    let dislikeCount = 0;
    reactions.forEach((r) => {
      const norm = normalizeReactionType(r.reactionType);
      if (norm === 'love') loveCount += 1;
      else if (norm === 'like') likeCount += 1;
      else dislikeCount += 1;
    });

    return {
      oficioTotal,
      aliceTotal,
      total: oficioTotal + aliceTotal,
      photoCount,
      videoCount,
      textCount,
      active24hCount,
      archivedCount,
      loveCount,
      likeCount,
      dislikeCount,
    };
  }, [posts, reactions, nowMs]);

  return (
    <div className="space-y-8">
      <section className="va-glass-card p-6 sm:p-8 space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] font-semibold" style={{ color: 'var(--va-gold)' }}>
          Contadores em Tempo Real
        </p>
        <h2 className="font-editorial text-3xl sm:text-4xl font-semibold" style={{ color: 'var(--va-text)' }}>
          As nossas memórias
        </h2>
        <p className="text-sm" style={{ color: 'var(--va-text-muted)' }}>
          Cada publicação conta — tanto as recentes no mural de 24 horas como todas as guardadas no Baú.
        </p>
      </section>

      {/* Main 3 Counters (Ofício, Alice, Total) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="va-surface-card va-surface-card-interactive p-6 sm:p-7 space-y-2">
          <p className="text-xs uppercase tracking-[0.16em] font-medium" style={{ color: 'var(--va-text-muted)' }}>
            Ofício
          </p>
          <p className="font-editorial text-5xl font-semibold tabular-nums" style={{ color: 'var(--va-accent)' }}>
            {stats.oficioTotal}
          </p>
          <p className="text-xs" style={{ color: 'var(--va-text-muted)' }}>
            Total de publicações realizadas
          </p>
        </div>

        <div className="va-surface-card va-surface-card-interactive p-6 sm:p-7 space-y-2">
          <p className="text-xs uppercase tracking-[0.16em] font-medium" style={{ color: 'var(--va-text-muted)' }}>
            Alice
          </p>
          <p className="font-editorial text-5xl font-semibold tabular-nums" style={{ color: 'var(--va-accent)' }}>
            {stats.aliceTotal}
          </p>
          <p className="text-xs" style={{ color: 'var(--va-text-muted)' }}>
            Total de publicações realizadas
          </p>
        </div>

        <div
          className="rounded-3xl p-6 sm:p-7 space-y-2 shadow-lg"
          style={{
            backgroundImage: 'var(--va-btn-gradient)',
            color: 'var(--va-accent-fg)',
            boxShadow: '0 16px 32px -12px var(--va-accent-glow)',
          }}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs uppercase tracking-[0.16em] opacity-85 font-medium">
              Total
            </p>
            <Heart className="w-4 h-4 fill-current opacity-90" />
          </div>
          <p className="font-editorial text-5xl font-semibold tabular-nums">
            {stats.total}
          </p>
          <p className="text-xs opacity-85">
            Soma das publicações dos dois
          </p>
        </div>
      </div>

      {/* Detailed Format & Archive Breakdown */}
      <div className="va-surface-card p-6 sm:p-8 space-y-5">
        <h3 className="font-editorial text-2xl font-semibold" style={{ color: 'var(--va-text)' }}>
          Detalhes do vosso arquivo
        </h3>

        <div
          className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-3 border-t"
          style={{ borderColor: 'var(--va-border)' }}
        >
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs" style={{ color: 'var(--va-text-muted)' }}>
              <Camera className="w-3.5 h-3.5" style={{ color: 'var(--va-accent)' }} />
              <span>Fotografias</span>
            </div>
            <p className="text-2xl font-semibold tabular-nums" style={{ color: 'var(--va-text)' }}>
              {stats.photoCount}
            </p>
          </div>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs" style={{ color: 'var(--va-text-muted)' }}>
              <Video className="w-3.5 h-3.5" style={{ color: 'var(--va-accent)' }} />
              <span>Vídeos</span>
            </div>
            <p className="text-2xl font-semibold tabular-nums" style={{ color: 'var(--va-text)' }}>
              {stats.videoCount}
            </p>
          </div>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs" style={{ color: 'var(--va-text-muted)' }}>
              <FileText className="w-3.5 h-3.5" style={{ color: 'var(--va-accent)' }} />
              <span>Textos</span>
            </div>
            <p className="text-2xl font-semibold tabular-nums" style={{ color: 'var(--va-text)' }}>
              {stats.textCount}
            </p>
          </div>

          <div className="space-y-1">
            <p className="text-xs" style={{ color: 'var(--va-text-muted)' }}>Mural 24h</p>
            <p className="text-2xl font-semibold tabular-nums" style={{ color: 'var(--va-text)' }}>
              {stats.active24hCount}
            </p>
          </div>

          <div className="space-y-1">
            <p className="text-xs" style={{ color: 'var(--va-text-muted)' }}>No Baú</p>
            <p className="text-2xl font-semibold tabular-nums" style={{ color: 'var(--va-text)' }}>
              {stats.archivedCount}
            </p>
          </div>
        </div>
      </div>

      {/* Reaction Summary Breakdown */}
      <div className="va-surface-card p-6 sm:p-8 space-y-5">
        <h3 className="font-editorial text-2xl font-semibold" style={{ color: 'var(--va-text)' }}>
          Reacções partilhadas
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t" style={{ borderColor: 'var(--va-border)' }}>
          <div
            className="p-4 rounded-2xl border flex items-center justify-between"
            style={{ backgroundColor: 'var(--va-surface-soft)', borderColor: 'var(--va-border)' }}
          >
            <div className="flex items-center gap-3">
              <Heart3DSvg active={true} className="w-6 h-6" />
              <span className="text-sm font-semibold" style={{ color: 'var(--va-text)' }}>AMEI</span>
            </div>
            <span className="font-editorial text-3xl font-semibold tabular-nums" style={{ color: 'var(--va-text)' }}>
              {stats.loveCount}
            </span>
          </div>

          <div
            className="p-4 rounded-2xl border flex items-center justify-between"
            style={{ backgroundColor: 'var(--va-surface-soft)', borderColor: 'var(--va-border)' }}
          >
            <div className="flex items-center gap-3">
              <ApprovalHandSvg active={true} className="w-6 h-6" />
              <span className="text-sm font-semibold" style={{ color: 'var(--va-text)' }}>GOSTEI</span>
            </div>
            <span className="font-editorial text-3xl font-semibold tabular-nums" style={{ color: 'var(--va-text)' }}>
              {stats.likeCount}
            </span>
          </div>

          <div
            className="p-4 rounded-2xl border flex items-center justify-between"
            style={{ backgroundColor: 'var(--va-surface-soft)', borderColor: 'var(--va-border)' }}
          >
            <div className="flex items-center gap-3">
              <BrokenHeartSvg active={true} split={true} className="w-6 h-6" />
              <span className="text-sm font-semibold" style={{ color: 'var(--va-text)' }}>NÃO GOSTEI</span>
            </div>
            <span className="font-editorial text-3xl font-semibold tabular-nums" style={{ color: 'var(--va-text)' }}>
              {stats.dislikeCount}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
