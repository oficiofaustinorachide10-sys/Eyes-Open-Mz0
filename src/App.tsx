import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import { Archive, Cake, Heart, Loader2, Plus, Sparkles } from 'lucide-react';
import emptyKeepsakeImg from './assets/images/vamos_amor_empty_keepsake_1796932894284.jpg';
import {
  ArchiveDayMeta,
  AppTab,
  MemoryPost,
  NotificationRecord,
  PostReaction,
  PostViewRecord,
  SpecialDateRecord,
  UserProfile,
} from './types';
import { formatUserErrorMessage, testFirestoreConnection } from './lib/errorHandler';
import {
  evaluateSignedInUser,
  logoutExclusive,
  signInWithGoogleExclusive,
  subscribeFirebaseAuthState,
} from './lib/authService';
import {
  archiveExpiredPostsInFirestore,
  markFeatureSeen,
  markNotificationAnimationPlayed,
  saveUserLastTheme,
  subscribeArchiveDays,
  subscribeCoupleUsers,
  subscribeNotifications,
  subscribePosts,
  subscribeReactions,
  subscribeSpecialDates,
  subscribeViews,
} from './lib/db';
import {
  THEME_CATALOG,
  applyThemeToDocument,
  pickNextSessionTheme,
} from './lib/themeEngine';
import {
  COUPLE_BIRTHDAYS,
  formatCountdownLabelPt,
  getNextAnnualOccurrence,
  syncAssistantReminders,
} from './lib/reminders';
import { WelcomeAuthView } from './components/WelcomeAuthView';
import { NavigationShell } from './components/NavigationShell';
import { MemoryCard } from './components/MemoryCard';
import { MemoryComposerModal } from './components/MemoryComposerModal';
import { MemoryDetailModal } from './components/MemoryDetailModal';
import { ArchiveVaultView } from './components/ArchiveVaultView';
import { StatsView } from './components/StatsView';
import { ProfilesView } from './components/ProfilesView';
import { MemorableDatesView } from './components/MemorableDatesView';
import { BirthdaysView } from './components/BirthdaysView';
import { NotificationsView } from './components/NotificationsView';
import { ReactionCelebrationOverlay } from './components/ReactionCelebrationOverlay';

const HOME_PAGE_SIZE = 10;

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [pendingIdentityUser, setPendingIdentityUser] = useState<FirebaseUser | null>(null);
  const [pendingOficioProfile, setPendingOficioProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const isManualSignInRef = useRef(false);
  const appliedThemeForUserRef = useRef<string | null>(null);
  const initialNotifQueueCapturedRef = useRef<boolean>(false);
  const reminderSyncedKeyRef = useRef<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('inicio');
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [openedPostId, setOpenedPostId] = useState<string | null>(null);
  const [homeVisibleCount, setHomeVisibleCount] = useState(HOME_PAGE_SIZE);

  // Real-time Firestore state
  const [coupleUsers, setCoupleUsers] = useState<UserProfile[]>([]);
  const [posts, setPosts] = useState<MemoryPost[]>([]);
  const [reactions, setReactions] = useState<PostReaction[]>([]);
  const [views, setViews] = useState<PostViewRecord[]>([]);
  const [archiveDays, setArchiveDays] = useState<Record<string, ArchiveDayMeta>>({});
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [notificationsLoaded, setNotificationsLoaded] = useState(false);
  const [specialDates, setSpecialDates] = useState<SpecialDateRecord[]>([]);
  const [specialDatesLoaded, setSpecialDatesLoaded] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Sequential celebration queue for offline-to-return reaction notifications
  const [celebrationQueue, setCelebrationQueue] = useState<NotificationRecord[]>([]);
  const [celebrationInitialTotal, setCelebrationInitialTotal] = useState<number>(0);

  // 1. Validate Firestore connectivity on boot & ensure baseline theme variables
  useEffect(() => {
    applyThemeToDocument(THEME_CATALOG[0]);
    testFirestoreConnection();
  }, []);

  // 2. Live 15s clock tick for 24-hour expiration & birthday countdown accuracy
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  // 3. Firebase Auth Readiness Gate (session restoration on page load)
  useEffect(() => {
    const unsubscribe = subscribeFirebaseAuthState(async (fbUser) => {
      if (isManualSignInRef.current) {
        return;
      }

      if (!fbUser) {
        setCurrentUser(null);
        setPendingIdentityUser(null);
        setPendingOficioProfile(null);
        appliedThemeForUserRef.current = null;
        initialNotifQueueCapturedRef.current = false;
        reminderSyncedKeyRef.current = null;
        setCelebrationQueue([]);
        applyThemeToDocument(THEME_CATALOG[0]);
        setAuthReady(true);
        return;
      }

      try {
        const res = await evaluateSignedInUser(fbUser, 'returning');
        if (res.status === 'authenticated') {
          setCurrentUser(res.profile);
          setPendingIdentityUser(null);
          setAuthError(null);
        } else if (res.status === 'identity_required') {
          setPendingIdentityUser(res.fbUser);
          setCurrentUser(null);
        } else {
          setAuthError(res.reason);
          setPendingIdentityUser(null);
          setCurrentUser(null);
        }
      } catch (err: unknown) {
        setAuthError(formatUserErrorMessage(err, 'Erro ao verificar a sessão.'));
        setCurrentUser(null);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleGoogleSignIn = async (intent: 'onboarding' | 'returning') => {
    setAuthError(null);
    setLoadingAuth(true);
    isManualSignInRef.current = true;

    try {
      const fbUser = await signInWithGoogleExclusive();
      const result = await evaluateSignedInUser(fbUser, intent);

      if (result.status === 'authenticated') {
        setPendingIdentityUser(null);
        if (result.showOficioWelcome) {
          setPendingOficioProfile(result.profile);
          setCurrentUser(null);
        } else {
          setCurrentUser(result.profile);
        }
      } else if (result.status === 'identity_required') {
        setPendingIdentityUser(result.fbUser);
        setCurrentUser(null);
      } else {
        setAuthError(result.reason);
        setPendingIdentityUser(null);
        setCurrentUser(null);
      }
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') {
        setAuthError('A janela de início de sessão foi fechada antes de concluir.');
      } else if (err?.code === 'auth/popup-blocked') {
        setAuthError('O navegador bloqueou a janela de início de sessão Google. Permita pop-ups e tente novamente.');
      } else {
        setAuthError(
          formatUserErrorMessage(err, 'Não foi possível iniciar sessão com Google. Tente novamente.')
        );
      }
    } finally {
      isManualSignInRef.current = false;
      setLoadingAuth(false);
      setAuthReady(true);
    }
  };

  // 4. Silent automatic per-session theme rotation on login/session entry
  useEffect(() => {
    if (!authReady || !currentUser?.userId) return;
    if (appliedThemeForUserRef.current === currentUser.userId) return;

    appliedThemeForUserRef.current = currentUser.userId;
    const chosen = pickNextSessionTheme(currentUser.lastThemeId);
    applyThemeToDocument(chosen);
    saveUserLastTheme(currentUser.userId, chosen.id);
  }, [authReady, currentUser?.userId]);

  // 5. Attach real-time Firestore listeners ONLY after auth is ready and user is verified
  useEffect(() => {
    if (!authReady || !currentUser?.userId) {
      setPosts([]);
      setReactions([]);
      setViews([]);
      setCoupleUsers([]);
      setArchiveDays({});
      setNotifications([]);
      setNotificationsLoaded(false);
      setSpecialDates([]);
      setSpecialDatesLoaded(false);
      setDataLoaded(false);
      return;
    }

    const unsubUsers = subscribeCoupleUsers((users) => {
      setCoupleUsers(users);
      const mine = users.find((u) => u.userId === currentUser.userId);
      if (mine) {
        setCurrentUser(mine);
      }
    });

    const unsubPosts = subscribePosts((nextPosts) => {
      setPosts(nextPosts);
      setDataLoaded(true);
    });

    const unsubReactions = subscribeReactions(setReactions);
    const unsubViews = subscribeViews(setViews);
    const unsubArchiveDays = subscribeArchiveDays(setArchiveDays);
    const unsubNotifications = subscribeNotifications((next) => {
      setNotifications(next);
      setNotificationsLoaded(true);
    });
    const unsubSpecialDates = subscribeSpecialDates((next) => {
      setSpecialDates(next);
      setSpecialDatesLoaded(true);
    });

    return () => {
      unsubUsers();
      unsubPosts();
      unsubReactions();
      unsubViews();
      unsubArchiveDays();
      unsubNotifications();
      unsubSpecialDates();
    };
  }, [authReady, currentUser?.userId]);

  // 6. Automatically archive any posts that completed 24 hours
  useEffect(() => {
    if (!currentUser || posts.length === 0) return;
    archiveExpiredPostsInFirestore(posts);
  }, [posts, nowMs, currentUser?.userId]);

  // 7. Capture pending unplayed reaction notifications once per session entry (offline-to-return queue)
  useEffect(() => {
    if (!currentUser?.userId || !notificationsLoaded) return;
    if (initialNotifQueueCapturedRef.current) return;

    initialNotifQueueCapturedRef.current = true;
    const pendingReactions = notifications
      .filter(
        (n) =>
          n.kind === 'reaction' &&
          !n.animationPlayed &&
          n.senderId !== currentUser.userId &&
          (n.recipientId === currentUser.userId || n.recipientRole === currentUser.role)
      )
      .sort((a, b) => {
        const aMs = a.updatedAt?.toMillis() ?? a.createdAt?.toMillis() ?? 0;
        const bMs = b.updatedAt?.toMillis() ?? b.createdAt?.toMillis() ?? 0;
        return aMs - bMs;
      });

    if (pendingReactions.length > 0) {
      setCelebrationQueue(pendingReactions);
      setCelebrationInitialTotal(pendingReactions.length);
    }
  }, [currentUser?.userId, notificationsLoaded, notifications]);

  // 8. Sync ASSISTENTE VAMOS AMOR upcoming birthday & special date reminders
  useEffect(() => {
    if (!currentUser?.userId || !notificationsLoaded || !specialDatesLoaded) return;
    const syncKey = `${currentUser.userId}_${specialDates.length}_${new Date(nowMs).toDateString()}`;
    if (reminderSyncedKeyRef.current === syncKey) return;
    reminderSyncedKeyRef.current = syncKey;

    syncAssistantReminders({
      currentUser,
      specialDates,
      existingNotifications: notifications,
      nowMs,
    });
  }, [currentUser, specialDates, notifications, notificationsLoaded, specialDatesLoaded, nowMs]);

  const usersById = useMemo(() => {
    const map: Record<string, UserProfile> = {};
    coupleUsers.forEach((u) => {
      map[u.userId] = u;
    });
    if (currentUser) {
      map[currentUser.userId] = currentUser;
    }
    return map;
  }, [coupleUsers, currentUser]);

  const partnerUser = useMemo(() => {
    if (!currentUser) return null;
    return coupleUsers.find((u) => u.userId !== currentUser.userId) || null;
  }, [coupleUsers, currentUser]);

  const reactionsByPost = useMemo(() => {
    const map: Record<string, PostReaction[]> = {};
    reactions.forEach((r) => {
      if (!map[r.postId]) map[r.postId] = [];
      map[r.postId].push(r);
    });
    return map;
  }, [reactions]);

  const viewsByPost = useMemo(() => {
    const map: Record<string, PostViewRecord> = {};
    views.forEach((v) => {
      map[v.postId] = v;
    });
    return map;
  }, [views]);

  const unreadNotificationsCount = useMemo(() => {
    if (!currentUser) return 0;
    return notifications.filter(
      (n) =>
        !n.read &&
        (n.recipientId === currentUser.userId || n.recipientRole === currentUser.role)
    ).length;
  }, [notifications, currentUser]);

  const partnerUpcomingBirthday = useMemo(() => {
    if (!currentUser) return null;
    const preset = COUPLE_BIRTHDAYS.find((b) => b.role !== currentUser.role);
    if (!preset) return null;
    const occ = getNextAnnualOccurrence(preset.month, preset.day, preset.birthYear, nowMs);
    if (occ.daysUntil > 30) return null;
    return { preset, occ };
  }, [currentUser, nowMs]);

  const activeHomePosts = useMemo(() => {
    return posts.filter((post) => {
      if (post.archived) return false;
      const exp = post.expiresAt?.toMillis();
      if (typeof exp === 'number' && exp <= nowMs) return false;
      return true;
    });
  }, [posts, nowMs]);

  const archivedCount = useMemo(() => {
    return posts.length - activeHomePosts.length;
  }, [posts.length, activeHomePosts.length]);

  const openedPost = useMemo(() => {
    if (!openedPostId) return null;
    return posts.find((p) => p.postId === openedPostId) || null;
  }, [posts, openedPostId]);

  const handleSelectTab = (tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (currentUser) {
      if (tab === 'recordar' && !currentUser.seenFeatures?.memoriasRecordar) {
        markFeatureSeen(currentUser.userId, currentUser.seenFeatures, 'memoriasRecordar');
      } else if (tab === 'aniversarios' && !currentUser.seenFeatures?.aniversarios) {
        markFeatureSeen(currentUser.userId, currentUser.seenFeatures, 'aniversarios');
      }
    }
  };

  const handleCompleteCelebration = (notificationId: string) => {
    markNotificationAnimationPlayed(notificationId);
    setCelebrationQueue((prev) => prev.filter((item) => item.notificationId !== notificationId));
  };

  const handleLogout = async () => {
    await logoutExclusive();
    setCurrentUser(null);
    setPendingIdentityUser(null);
    setPendingOficioProfile(null);
    appliedThemeForUserRef.current = null;
    initialNotifQueueCapturedRef.current = false;
    reminderSyncedKeyRef.current = null;
    setCelebrationQueue([]);
    applyThemeToDocument(THEME_CATALOG[0]);
    setActiveTab('inicio');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen va-canvas flex flex-col items-center justify-center p-6 space-y-4">
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-md"
          style={{ backgroundColor: 'var(--va-accent)', color: 'var(--va-accent-fg)' }}
        >
          <Heart className="w-6 h-6 fill-current" />
        </div>
        <p className="font-editorial text-3xl font-semibold" style={{ color: 'var(--va-accent)' }}>
          VAMOS AMOR!
        </p>
        <div className="inline-flex items-center gap-2 text-sm" style={{ color: 'var(--va-text-muted)' }}>
          <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--va-accent)' }} />
          <span>A preparar o vosso espaço privado...</span>
        </div>
      </div>
    );
  }

  if (!currentUser || pendingIdentityUser || pendingOficioProfile) {
    return (
      <WelcomeAuthView
        pendingIdentityUser={pendingIdentityUser}
        pendingOficioProfile={pendingOficioProfile}
        loadingAuth={loadingAuth}
        errorMessage={authError}
        onGoogleSignIn={handleGoogleSignIn}
        onOficioBound={(profile) => {
          setPendingIdentityUser(null);
          setPendingOficioProfile(profile);
          setAuthError(null);
        }}
        onConfirmOficioWelcome={() => {
          if (pendingOficioProfile) {
            setCurrentUser(pendingOficioProfile);
            setPendingOficioProfile(null);
          }
        }}
        onAliceBound={(profile) => {
          setPendingIdentityUser(null);
          setCurrentUser(profile);
          setAuthError(null);
        }}
        onCancelPendingAuth={async () => {
          setPendingIdentityUser(null);
          setPendingOficioProfile(null);
          setAuthError(null);
        }}
      />
    );
  }

  const firstName = currentUser.fullName.split(' ')[0];
  const displayedHomePosts = activeHomePosts.slice(0, homeVisibleCount);
  const hasMoreHome = activeHomePosts.length > homeVisibleCount;
  const currentCelebration = celebrationQueue[0] || null;
  const celebrationIndex = Math.max(0, celebrationInitialTotal - celebrationQueue.length);

  return (
    <NavigationShell
      currentUser={currentUser}
      activeTab={activeTab}
      unreadNotificationsCount={unreadNotificationsCount}
      onSelectTab={handleSelectTab}
      onOpenComposer={() => setIsComposerOpen(true)}
      onLogout={handleLogout}
    >
      {activeTab === 'inicio' && (
        <div className="space-y-8">
          {/* Personalized Welcome Header & Primary CTA */}
          <section className="va-glass-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <p className="text-xs uppercase tracking-[0.2em] font-semibold" style={{ color: 'var(--va-gold)' }}>
                VAMOS AMOR! ❤️
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl font-semibold" style={{ color: 'var(--va-text)' }}>
                Olá, {firstName}. Que memória vamos guardar hoje?
              </h2>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--va-text-muted)' }}>
                As memórias publicadas ficam aqui durante 24 horas e depois passam automaticamente para o Baú.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsComposerOpen(true)}
              className="va-btn-primary min-h-[48px] px-6 py-3.5 rounded-2xl text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">Guardar uma memória</span>
            </button>
          </section>

          {/* ASSISTENTE VAMOS AMOR Upcoming Birthday Spotlight when <= 30 days */}
          {partnerUpcomingBirthday && (
            <section
              className="va-surface-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border"
              style={{ borderColor: 'var(--va-gold)' }}
            >
              <div className="flex items-start gap-4">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: 'var(--va-gold-soft)', color: 'var(--va-gold)' }}
                >
                  <Cake className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] font-semibold" style={{ color: 'var(--va-gold)' }}>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>ASSISTENTE VAMOS AMOR</span>
                  </div>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--va-text)' }}>
                    Hey! ❤️ Lembras-te do aniversário de {partnerUpcomingBirthday.preset.firstName} ({partnerUpcomingBirthday.preset.dateLabel})? Uma data especial está a aproximar-se ({formatCountdownLabelPt(partnerUpcomingBirthday.occ.daysUntil)})! Vai às opções e clica em <strong>ANIVERSÁRIOS</strong>.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleSelectTab('aniversarios')}
                className="va-btn-primary min-h-[44px] px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer shrink-0"
              >
                Ver aniversários
              </button>
            </section>
          )}

          {/* Feed Content */}
          {!dataLoaded ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-sm" style={{ color: 'var(--va-text-muted)' }}>
              <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--va-accent)' }} />
              <span>A carregar as vossas memórias...</span>
            </div>
          ) : activeHomePosts.length === 0 ? (
            <div className="va-surface-card overflow-hidden grid grid-cols-1 md:grid-cols-2 items-center">
              <div className="p-7 sm:p-9 space-y-4">
                <p className="text-xs uppercase tracking-[0.18em] font-semibold" style={{ color: 'var(--va-gold)' }}>
                  Mural das últimas 24 horas
                </p>
                <h3 className="font-editorial text-2xl sm:text-3xl font-semibold" style={{ color: 'var(--va-text)' }}>
                  Nenhuma memória recente no mural de hoje
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
                  Guarde uma fotografia, um vídeo ou algumas palavras especiais para partilhar hoje.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsComposerOpen(true)}
                    className="va-btn-primary min-h-[44px] px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Guardar uma memória</span>
                  </button>

                  {archivedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => handleSelectTab('memorias')}
                      className="min-h-[44px] px-4 py-2.5 rounded-2xl border text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--va-surface)',
                        borderColor: 'var(--va-border)',
                        color: 'var(--va-accent)',
                      }}
                    >
                      <Archive className="w-4 h-4" />
                      <span>Ver {archivedCount} no Baú</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="aspect-[4/3]" style={{ backgroundColor: 'var(--va-surface-soft)' }}>
                <img
                  src={emptyKeepsakeImg}
                  alt="Álbum em linho claro com fita dourada"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {displayedHomePosts.map((post) => (
                <MemoryCard
                  key={post.postId}
                  post={post}
                  currentUser={currentUser}
                  authorProfile={usersById[post.authorId]}
                  reactions={reactionsByPost[post.postId] || []}
                  viewRecord={viewsByPost[post.postId]}
                  nowMs={nowMs}
                  showExpiryCountdown={true}
                  onOpenMemory={(selected) => setOpenedPostId(selected.postId)}
                />
              ))}

              {hasMoreHome && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setHomeVisibleCount((prev) => prev + HOME_PAGE_SIZE)}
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
          )}
        </div>
      )}

      {activeTab === 'memorias' && (
        <ArchiveVaultView
          posts={posts}
          archiveDays={archiveDays}
          reactionsByPost={reactionsByPost}
          viewsByPost={viewsByPost}
          usersById={usersById}
          currentUser={currentUser}
          nowMs={nowMs}
          onOpenMemory={(selected) => setOpenedPostId(selected.postId)}
        />
      )}

      {activeTab === 'recordar' && (
        <MemorableDatesView
          currentUser={currentUser}
          partnerUser={partnerUser}
          specialDates={specialDates}
          nowMs={nowMs}
          onGoToBirthdays={() => handleSelectTab('aniversarios')}
        />
      )}

      {activeTab === 'aniversarios' && (
        <BirthdaysView
          currentUser={currentUser}
          specialDates={specialDates}
          nowMs={nowMs}
          onGoToMemorableDates={() => handleSelectTab('recordar')}
        />
      )}

      {activeTab === 'notificacoes' && (
        <NotificationsView
          currentUser={currentUser}
          notifications={notifications}
          onOpenPost={(postId) => setOpenedPostId(postId)}
          onNavigateTab={handleSelectTab}
        />
      )}

      {activeTab === 'estatisticas' && (
        <StatsView posts={posts} reactions={reactions} nowMs={nowMs} />
      )}

      {activeTab === 'perfil' && (
        <ProfilesView
          currentUser={currentUser}
          coupleUsers={coupleUsers}
          posts={posts}
          onLogout={handleLogout}
        />
      )}

      {isComposerOpen && (
        <MemoryComposerModal
          currentUser={currentUser}
          isModal={true}
          onClose={() => setIsComposerOpen(false)}
          onPublished={() => handleSelectTab('inicio')}
        />
      )}

      {openedPost && (
        <MemoryDetailModal
          post={openedPost}
          currentUser={currentUser}
          reactions={reactionsByPost[openedPost.postId] || []}
          viewRecord={viewsByPost[openedPost.postId]}
          onClose={() => setOpenedPostId(null)}
        />
      )}

      <ReactionCelebrationOverlay
        notification={currentCelebration}
        recipientFirstName={firstName}
        queueIndex={celebrationIndex}
        queueTotal={celebrationInitialTotal}
        onComplete={handleCompleteCelebration}
        onOpenPost={(postId) => setOpenedPostId(postId)}
      />
    </NavigationShell>
  );
}
