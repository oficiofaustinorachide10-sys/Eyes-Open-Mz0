import React, { useMemo } from 'react';
import { Camera, FileText, Heart, Video } from 'lucide-react';
import { MemoryPost } from '../types';

interface StatsViewProps {
  posts: MemoryPost[];
  nowMs: number;
}

export const StatsView: React.FC<StatsViewProps> = ({ posts, nowMs }) => {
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

    return {
      oficioTotal,
      aliceTotal,
      total: oficioTotal + aliceTotal,
      photoCount,
      videoCount,
      textCount,
      active24hCount,
      archivedCount,
    };
  }, [posts, nowMs]);

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-[#C59B57] font-semibold">
          Contadores em Tempo Real
        </p>
        <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#23151B]">
          As nossas memórias
        </h2>
        <p className="text-sm text-[#6E565F]">
          Cada publicação conta — tanto as recentes no mural de 24 horas como todas as guardadas no Baú.
        </p>
      </div>

      {/* Main 3 Counters (Ofício, Alice, Total) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-[#EFE4E7] rounded-3xl p-6 sm:p-7 space-y-2">
          <p className="text-xs uppercase tracking-[0.16em] text-[#6E565F] font-medium">
            Ofício
          </p>
          <p className="font-editorial text-5xl font-semibold text-[#6B1D36] tabular-nums">
            {stats.oficioTotal}
          </p>
          <p className="text-xs text-[#6E565F]">
            Total de publicações realizadas
          </p>
        </div>

        <div className="bg-white border border-[#EFE4E7] rounded-3xl p-6 sm:p-7 space-y-2">
          <p className="text-xs uppercase tracking-[0.16em] text-[#6E565F] font-medium">
            Alice
          </p>
          <p className="font-editorial text-5xl font-semibold text-[#6B1D36] tabular-nums">
            {stats.aliceTotal}
          </p>
          <p className="text-xs text-[#6E565F]">
            Total de publicações realizadas
          </p>
        </div>

        <div className="bg-[#6B1D36] text-white rounded-3xl p-6 sm:p-7 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs uppercase tracking-[0.16em] text-[#F3DDE3] font-medium">
              Total
            </p>
            <Heart className="w-4 h-4 text-[#E6D5B8] fill-[#E6D5B8]" />
          </div>
          <p className="font-editorial text-5xl font-semibold text-white tabular-nums">
            {stats.total}
          </p>
          <p className="text-xs text-[#F3DDE3]">
            Soma das publicações dos dois
          </p>
        </div>
      </div>

      {/* Detailed Format & Archive Breakdown */}
      <div className="bg-white border border-[#EFE4E7] rounded-3xl p-6 sm:p-8 space-y-5">
        <h3 className="font-editorial text-2xl font-semibold text-[#23151B]">
          Detalhes do vosso arquivo
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-2 border-t border-[#F2E4E8]">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs text-[#6E565F]">
              <Camera className="w-3.5 h-3.5 text-[#6B1D36]" />
              <span>Fotografias</span>
            </div>
            <p className="text-2xl font-semibold text-[#23151B] tabular-nums">
              {stats.photoCount}
            </p>
          </div>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs text-[#6E565F]">
              <Video className="w-3.5 h-3.5 text-[#6B1D36]" />
              <span>Vídeos</span>
            </div>
            <p className="text-2xl font-semibold text-[#23151B] tabular-nums">
              {stats.videoCount}
            </p>
          </div>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs text-[#6E565F]">
              <FileText className="w-3.5 h-3.5 text-[#6B1D36]" />
              <span>Textos</span>
            </div>
            <p className="text-2xl font-semibold text-[#23151B] tabular-nums">
              {stats.textCount}
            </p>
          </div>

          <div className="space-y-1">
            <p className="text-xs text-[#6E565F]">Mural 24h</p>
            <p className="text-2xl font-semibold text-[#23151B] tabular-nums">
              {stats.active24hCount}
            </p>
          </div>

          <div className="space-y-1">
            <p className="text-xs text-[#6E565F]">No Baú</p>
            <p className="text-2xl font-semibold text-[#23151B] tabular-nums">
              {stats.archivedCount}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
