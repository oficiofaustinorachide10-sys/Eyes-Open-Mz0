import React, { useMemo, useState } from 'react';
import { ArrowLeft, Calendar, Check, Edit3, FolderHeart, X } from 'lucide-react';
import bauHeroImg from '../assets/images/vamos_amor_bau_memorias_1796932893658.jpg';
import emptyKeepsakeImg from '../assets/images/vamos_amor_empty_keepsake_1796932894284.jpg';
import {
  ArchiveDayMeta,
  MemoryPost,
  PostReaction,
  PostViewRecord,
  UserProfile,
} from '../types';
import {
  formatDayHeading,
  getDefaultDayTheme,
  getMonthNamePt,
} from '../lib/dateUtils';
import { MAX_DAY_TITLE_LENGTH, saveArchiveDayTitle } from '../lib/db';
import { MemoryCard } from './MemoryCard';

interface ArchiveVaultViewProps {
  posts: MemoryPost[];
  archiveDays: Record<string, ArchiveDayMeta>;
  reactionsByPost: Record<string, PostReaction[]>;
  viewsByPost: Record<string, PostViewRecord>;
  usersById: Record<string, UserProfile>;
  currentUser: UserProfile;
  nowMs: number;
  onOpenMemory: (post: MemoryPost) => void;
}

const PAGE_SIZE = 10;

export const ArchiveVaultView: React.FC<ArchiveVaultViewProps> = ({
  posts,
  archiveDays,
  reactionsByPost,
  viewsByPost,
  usersById,
  currentUser,
  nowMs,
  onOpenMemory,
}) => {
  const archivedPosts = useMemo(() => {
    return posts.filter((post) => {
      if (post.archived) return true;
      const exp = post.expiresAt?.toMillis();
      return typeof exp === 'number' && exp <= nowMs;
    });
  }, [posts, nowMs]);

  const yearsAvailable = useMemo(() => {
    const set = new Set<number>();
    archivedPosts.forEach((p) => set.add(p.year));
    if (set.size === 0) set.add(new Date(nowMs).getFullYear());
    return Array.from(set).sort((a, b) => b - a);
  }, [archivedPosts, nowMs]);

  const [selectedYear, setSelectedYear] = useState<number>(() => yearsAvailable[0]);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  const [editingDayKey, setEditingDayKey] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [savingTitle, setSavingTitle] = useState(false);

  const monthsInYear = useMemo(() => {
    const monthCounts: Record<number, number> = {};
    archivedPosts
      .filter((p) => p.year === selectedYear)
      .forEach((p) => {
        monthCounts[p.month] = (monthCounts[p.month] || 0) + 1;
      });
    return monthCounts;
  }, [archivedPosts, selectedYear]);

  const daysInSelectedMonth = useMemo(() => {
    if (selectedMonth === null) return [];
    const grouped: Record<string, { dayKey: string; year: number; month: number; day: number; posts: MemoryPost[] }> = {};
    archivedPosts
      .filter((p) => p.year === selectedYear && p.month === selectedMonth)
      .forEach((p) => {
        if (!grouped[p.dayKey]) {
          grouped[p.dayKey] = {
            dayKey: p.dayKey,
            year: p.year,
            month: p.month,
            day: p.day,
            posts: [],
          };
        }
        grouped[p.dayKey].posts.push(p);
      });

    return Object.values(grouped).sort((a, b) => b.day - a.day);
  }, [archivedPosts, selectedYear, selectedMonth]);

  const selectedDayGroup = useMemo(() => {
    if (!selectedDayKey) return null;
    return daysInSelectedMonth.find((d) => d.dayKey === selectedDayKey) || null;
  }, [daysInSelectedMonth, selectedDayKey]);

  const handleSaveTitle = async (group: { dayKey: string; year: number; month: number; day: number }) => {
    if (!draftTitle.trim() || savingTitle) return;
    setSavingTitle(true);
    try {
      await saveArchiveDayTitle({
        date: group.dayKey,
        year: group.year,
        month: group.month,
        day: group.day,
        title: draftTitle,
        userId: currentUser.userId,
        exists: Boolean(archiveDays[group.dayKey]),
      });
      setEditingDayKey(null);
    } finally {
      setSavingTitle(false);
    }
  };

  if (selectedDayGroup) {
    const meta = archiveDays[selectedDayGroup.dayKey];
    const dayTitle = meta?.title || getDefaultDayTheme(selectedDayGroup.dayKey);
    const displayedPosts = selectedDayGroup.posts.slice(0, visibleCount);
    const hasMore = selectedDayGroup.posts.length > visibleCount;

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setSelectedDayKey(null);
              setVisibleCount(PAGE_SIZE);
              setEditingDayKey(null);
            }}
            className="min-h-[44px] px-4 py-2 rounded-2xl border text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            style={{
              backgroundColor: 'var(--va-surface)',
              borderColor: 'var(--va-border)',
              color: 'var(--va-text)',
            }}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar aos dias de {getMonthNamePt(selectedDayGroup.month)}</span>
          </button>
        </div>

        <div className="va-glass-card p-6 sm:p-8 space-y-3">
          <p className="text-xs uppercase tracking-[0.2em] font-semibold tabular-nums" style={{ color: 'var(--va-gold)' }}>
            {formatDayHeading(selectedDayGroup.year, selectedDayGroup.month, selectedDayGroup.day)}
          </p>

          {editingDayKey === selectedDayGroup.dayKey ? (
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <input
                type="text"
                maxLength={MAX_DAY_TITLE_LENGTH}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Ex: Um dia especial"
                className="flex-1 min-h-[44px] px-4 py-2 rounded-2xl border text-sm focus:outline-none"
                style={{
                  backgroundColor: 'var(--va-surface-soft)',
                  borderColor: 'var(--va-accent)',
                  color: 'var(--va-text)',
                }}
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingTitle}
                  onClick={() => handleSaveTitle(selectedDayGroup)}
                  className="va-btn-primary min-h-[44px] px-4 rounded-2xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Guardar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingDayKey(null)}
                  className="min-h-[44px] px-3 rounded-2xl border text-xs cursor-pointer"
                  style={{ borderColor: 'var(--va-border)', color: 'var(--va-text-muted)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-editorial text-3xl sm:text-4xl font-semibold" style={{ color: 'var(--va-text)' }}>
                  {dayTitle}
                </h2>
                <p className="text-sm mt-1 tabular-nums" style={{ color: 'var(--va-text-muted)' }}>
                  Memórias deste dia · {selectedDayGroup.posts.length}{' '}
                  {selectedDayGroup.posts.length === 1 ? 'memória guardada' : 'memórias guardadas'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingDayKey(selectedDayGroup.dayKey);
                  setDraftTitle(dayTitle);
                }}
                className="min-h-[44px] px-4 py-2 rounded-2xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: 'var(--va-surface)',
                  borderColor: 'var(--va-border)',
                  color: 'var(--va-accent)',
                }}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editar título do dia</span>
              </button>
            </div>
          )}
        </div>

        <div className="space-y-6">
          {displayedPosts.map((post) => (
            <MemoryCard
              key={post.postId}
              post={post}
              currentUser={currentUser}
              authorProfile={usersById[post.authorId]}
              reactions={reactionsByPost[post.postId] || []}
              viewRecord={viewsByPost[post.postId]}
              nowMs={nowMs}
              showExpiryCountdown={false}
              onOpenMemory={onOpenMemory}
            />
          ))}
        </div>

        {hasMore && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
              className="min-h-[44px] px-6 py-2.5 rounded-2xl border text-sm font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--va-surface)',
                borderColor: 'var(--va-border)',
                color: 'var(--va-accent)',
              }}
            >
              Carregar mais memórias
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Editorial Banner */}
      <section className="va-glass-card overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-3">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.22em] font-semibold" style={{ color: 'var(--va-gold)' }}>
            <span>Arquivo Permanente</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {archivedPosts.length}{' '}
              {archivedPosts.length === 1 ? 'registo' : 'registos'}
            </span>
          </div>
          <h2 className="font-editorial text-3xl sm:text-4xl font-semibold leading-tight" style={{ color: 'var(--va-text)' }}>
            O NOSSO BAÚ DE MEMÓRIAS ❤️
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
            Depois de 24 horas na página inicial, cada fotografia, vídeo e palavra fica guardado aqui para sempre, organizado por ano, mês e dia.
          </p>
        </div>
        <div className="relative md:col-span-5 min-h-[190px]" style={{ backgroundColor: 'var(--va-surface-soft)' }}>
          <img
            src={bauHeroImg}
            alt="Álbum de memórias em linho cor de vinho com pétalas rosa"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/15 via-transparent to-transparent" />
        </div>
      </section>

      {archivedPosts.length === 0 ? (
        <div className="va-surface-card overflow-hidden grid grid-cols-1 md:grid-cols-2 items-center">
          <div className="p-8 space-y-3">
            <h3 className="font-editorial text-2xl sm:text-3xl font-semibold" style={{ color: 'var(--va-text)' }}>
              O baú aguarda a primeira recordação arquivada
            </h3>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
              Assim que uma publicação completar 24 horas na página inicial, ela será movida automaticamente para a categoria da data em que foi criada, sem nunca se perder.
            </p>
          </div>
          <div className="aspect-[4/3]" style={{ backgroundColor: 'var(--va-surface-soft)' }}>
            <img
              src={emptyKeepsakeImg}
              alt="Álbum aberto em linho claro com fita dourada"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {yearsAvailable.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => {
                  setSelectedYear(yr);
                  setSelectedMonth(null);
                  setSelectedDayKey(null);
                }}
                className="min-h-[44px] px-5 py-2 rounded-2xl text-sm font-semibold tabular-nums border transition-all cursor-pointer"
                style={
                  selectedYear === yr
                    ? {
                        backgroundImage: 'var(--va-btn-gradient)',
                        color: 'var(--va-accent-fg)',
                        borderColor: 'var(--va-accent)',
                        boxShadow: '0 8px 20px -8px var(--va-accent-glow)',
                      }
                    : {
                        backgroundColor: 'var(--va-surface)',
                        color: 'var(--va-text)',
                        borderColor: 'var(--va-border)',
                      }
                }
              >
                {yr}
              </button>
            ))}
          </div>

          {selectedMonth === null ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {Array.from({ length: 12 }, (_, idx) => idx + 1).map((monthNum) => {
                const count = monthsInYear[monthNum] || 0;
                const hasMemories = count > 0;
                return (
                  <button
                    key={monthNum}
                    type="button"
                    disabled={!hasMemories}
                    onClick={() => setSelectedMonth(monthNum)}
                    className={`va-surface-card p-5 text-left transition-all flex flex-col justify-between min-h-[120px] ${
                      hasMemories
                        ? 'va-surface-card-interactive hover:-translate-y-0.5 cursor-pointer'
                        : 'opacity-45 cursor-default'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Calendar
                        className="w-4 h-4"
                        style={{ color: hasMemories ? 'var(--va-accent)' : 'var(--va-text-muted)' }}
                      />
                      {hasMemories && (
                        <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--va-gold)' }}>
                          {count}
                        </span>
                      )}
                    </div>
                    <div className="pt-3">
                      <p className="font-editorial text-2xl font-semibold leading-tight" style={{ color: 'var(--va-text)' }}>
                        {getMonthNamePt(monthNum)}
                      </p>
                      <p className="text-xs tabular-nums mt-0.5" style={{ color: 'var(--va-text-muted)' }}>
                        {hasMemories
                          ? `${count} ${count === 1 ? 'memória' : 'memórias'}`
                          : 'Sem memórias'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => setSelectedMonth(null)}
                  className="min-h-[44px] px-4 py-2 rounded-2xl border text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--va-surface)',
                    borderColor: 'var(--va-border)',
                    color: 'var(--va-text)',
                  }}
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Todos os meses de {selectedYear}</span>
                </button>
                <p className="font-editorial text-2xl font-semibold" style={{ color: 'var(--va-accent)' }}>
                  {getMonthNamePt(selectedMonth)} {selectedYear}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {daysInSelectedMonth.map((group) => {
                  const meta = archiveDays[group.dayKey];
                  const title = meta?.title || getDefaultDayTheme(group.dayKey);
                  return (
                    <button
                      key={group.dayKey}
                      type="button"
                      onClick={() => {
                        setSelectedDayKey(group.dayKey);
                        setVisibleCount(PAGE_SIZE);
                      }}
                      className="va-surface-card va-surface-card-interactive p-6 text-left transition-all hover:-translate-y-0.5 space-y-2 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs uppercase tracking-[0.16em] font-semibold tabular-nums" style={{ color: 'var(--va-gold)' }}>
                          {formatDayHeading(group.year, group.month, group.day)}
                        </span>
                        <FolderHeart className="w-4 h-4" style={{ color: 'var(--va-accent)' }} />
                      </div>
                      <h3 className="font-editorial text-2xl font-semibold leading-snug" style={{ color: 'var(--va-text)' }}>
                        {title}
                      </h3>
                      <p className="text-xs tabular-nums" style={{ color: 'var(--va-text-muted)' }}>
                        Memórias deste dia · {group.posts.length}{' '}
                        {group.posts.length === 1 ? 'memória guardada' : 'memórias guardadas'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
