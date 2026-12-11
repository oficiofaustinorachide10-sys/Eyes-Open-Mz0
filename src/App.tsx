import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import { Archive, Cake, Heart, Loader2, Plus, Sparkles } from 'lucide-react';
import emptyKeepsakeImg from './assets/images/vamos_amor_empty_keepsake_1796932894284.jpg';
import {
  ArchiveDayMeta,
  AppTab,
  AuthStateStatus,
  MemoryPost,
  NotificationRecord,
  PendingOnboardingRecord,
  PostReaction,
  PostViewRecord,
  SpecialDateRecord,
  UserProfile,
} from './types';
import { formatUserErrorMessage, testFirestoreConnection } from './lib/errorHandler';
import { auth, ensureAuthPersistence } from './lib/firebase';
import {
  clearStaleBrowserAuthCacheOnce,
  evaluateSignedInUser,
  fetchRegistrationClosedStatus,
  formatFirebaseAuthError,
  isEmailBlockedError,
  loginWithEmailAndPassword,
  logoutExclusive,
  processAuthRedirectResult,
  registerWithEmailAndPassword,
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
import { InvalidAccessState, WelcomeAuthView } from './components/WelcomeAuthView';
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
  const [authStatus, setAuthStatus] = useState<AuthStateStatus>('INITIALIZING');
  const [registrationClosed, setRegistrationClosed] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [pendingOnboarding, setPendingOnboarding] = useState<{
    fbUser: FirebaseUser;
    record: PendingOnboardingRecord;
  } | null>(null);
  const [pendingIdentityUser, setPendingIdentityUser] = useState<FirebaseUser | null>(null);
  const [pendingAssistantProfile, setPendingAssistantProfile] = useState<UserProfile | null>(null);
  const [invalidAccess, setInvalidAccess] = useState<InvalidAccessState | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const manualSignInInFlightRef = useRef(false);
  const authEvalSeqRef = useRef(0);
  const handledAuthUidRef = useRef<string | null>(null);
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

  const resolveFirebaseUserSession = async (fbUser: FirebaseUser | null) => {
    const evalSeq = ++authEvalSeqRef.current;

    if (!fbUser) {
      handledAuthUidRef.current = null;
      setCurrentUser(null);
      setPendingOnboarding(null);
      setPendingIdentityUser(null);
      setPendingAssistantProfile(null);
      appliedThemeForUserRef.current = null;
      initialNotifQueueCapturedRef.current = false;
      reminderSyncedKeyRef.current = null;
      setCelebrationQueue([]);
      applyThemeToDocument(THEME_CATALOG[0]);
      setAuthStatus('UNAUTHENTICATED');
      return;
    }

    try {
      const res = await evaluateSignedInUser(fbUser);
      if (evalSeq !== authEvalSeqRef.current) return;

      if (res.status === 'authenticated') {
        handledAuthUidRef.current = fbUser.uid;
        setRegistrationClosed(res.registrationClosed);
        setInvalidAccess(null);
        setPendingOnboarding(null);
        setPendingIdentityUser(null);
        setPendingAssistantProfile(null);
        setAuthError(null);
        setCurrentUser(res.profile);
        setAuthStatus('AUTHENTICATED');
      } else if (res.status === 'onboarding_question_required') {
        handledAuthUidRef.current = fbUser.uid;
        setRegistrationClosed(res.registrationClosed);
        setInvalidAccess(null);
        setPendingOnboarding({ fbUser: res.fbUser, record: res.pendingOnboarding });
        setPendingIdentityUser(null);
        setPendingAssistantProfile(null);
        setCurrentUser(null);
        setAuthError(null);
        setAuthStatus('UNAUTHENTICATED');
      } else if (res.status === 'assistant_question_required') {
        handledAuthUidRef.current = fbUser.uid;
        setRegistrationClosed(res.registrationClosed);
        setInvalidAccess(null);
        setPendingOnboarding(null);
        setPendingIdentityUser(null);
        setPendingAssistantProfile(res.profile);
        setCurrentUser(null);
        setAuthError(null);
        setAuthStatus('UNAUTHENTICATED');
      } else if (res.status === 'identity_required') {
        handledAuthUidRef.current = fbUser.uid;
        setRegistrationClosed(res.registrationClosed);
        setInvalidAccess(null);
        setPendingOnboarding(null);
        setPendingAssistantProfile(null);
        setPendingIdentityUser(res.fbUser);
        setCurrentUser(null);
        setAuthError(null);
        setAuthStatus('UNAUTHENTICATED');
      } else {
        handledAuthUidRef.current = null;
        setInvalidAccess({ title: res.title, message: res.reason });
        setPendingOnboarding(null);
        setPendingIdentityUser(null);
        setPendingAssistantProfile(null);
        setCurrentUser(null);
        setAuthError(null);
        setAuthStatus('UNAUTHENTICATED');
        const closed = await fetchRegistrationClosedStatus();
        if (evalSeq === authEvalSeqRef.current && closed) {
          setRegistrationClosed(true);
        }
      }
    } catch (err: unknown) {
      if (evalSeq !== authEvalSeqRef.current) return;
      handledAuthUidRef.current = null;
      setAuthError(
        formatFirebaseAuthError(
          err,
          formatUserErrorMessage(err, 'Erro ao verificar a sessão autenticada.')
        )
      );
      setCurrentUser(null);
      setAuthStatus('UNAUTHENTICATED');
    }
  };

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

  // 3. Global Auth Boot Sequence (INITIALIZING -> AUTHENTICATED | UNAUTHENTICATED)
  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    const initializeAuthSession = async () => {
      const [, closedOnBoot] = await Promise.all([
        ensureAuthPersistence(),
        fetchRegistrationClosedStatus(),
      ]);
      if (cancelled) return;
      setRegistrationClosed(closedOnBoot);

      const redirectOutcome = await processAuthRedirectResult();
      if (cancelled) return;

      if (redirectOutcome.error) {
        setAuthError(redirectOutcome.error);
      }

      await auth.authStateReady();
      if (cancelled) return;

      await clearStaleBrowserAuthCacheOnce();
      if (cancelled) return;

      unsubscribe = subscribeFirebaseAuthState(async (fbUser) => {
        if (cancelled || manualSignInInFlightRef.current) {
          return;
        }
        if (fbUser && handledAuthUidRef.current === fbUser.uid) {
          return;
        }
        await resolveFirebaseUserSession(fbUser);
      });
    };

    initializeAuthSession().catch((err: unknown) => {
      if (!cancelled) {
        setAuthError(
          formatFirebaseAuthError(err, 'Erro ao restaurar a sessão do Google Firebase.')
        );
        setAuthStatus('UNAUTHENTICATED');
      }
    });

    return () => {
      cancelled = true;
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, []);

  const handleEmailLogin = async (params: {
    email: string;
    password: string;
    rememberEmail: boolean;
  }) => {
    setAuthError(null);
    setInvalidAccess(null);
    setLoadingAuth(true);
    manualSignInInFlightRef.current = true;
    handledAuthUidRef.current = null;

    try {
      const fbUser = await loginWithEmailAndPassword(params);
      await resolveFirebaseUserSession(fbUser);
    } catch (err: unknown) {
      if (isEmailBlockedError(err)) {
        setInvalidAccess({
          title: 'E-MAIL BLOQUEADO',
          message: (err as Error).message,
        });
        setAuthStatus('UNAUTHENTICATED');
        return;
      }
      const message = formatFirebaseAuthError(
        err,
        'Não foi possível iniciar sessão. Verifique o seu Gmail e senha.'
      );
      setAuthError(message);
      setAuthStatus('UNAUTHENTICATED');
      throw err;
    } finally {
      manualSignInInFlightRef.current = false;
      setLoadingAuth(false);
    }
  };

  const handleEmailRegister = async (params: {
    fullName: string;
    email: string;
    password: string;
    rememberEmail: boolean;
  }) => {
    setAuthError(null);
    setInvalidAccess(null);
    setLoadingAuth(true);
    manualSignInInFlightRef.current = true;
    handledAuthUidRef.current = null;

    try {
      const res = await registerWithEmailAndPassword(params);
      handledAuthUidRef.current = res.fbUser.uid;
      setPendingOnboarding({ fbUser: res.fbUser, record: res.pendingOnboarding });
      setPendingIdentityUser(null);
      setPendingAssistantProfile(null);
      setCurrentUser(null);
      setAuthError(null);
      setAuthStatus('UNAUTHENTICATED');
    } catch (err: unknown) {
      if (isEmailBlockedError(err)) {
        setInvalidAccess({
          title: 'E-MAIL BLOQUEADO',
          message: (err as Error).message,
        });
        setAuthStatus('UNAUTHENTICATED');
        return;
      }
      if (err instanceof Error && err.message === 'NOME_INVALIDO') {
        throw err;
      }
      const message = formatFirebaseAuthError(
        err,
        'Não foi possível criar a conta. Tente novamente.'
      );
      setAuthError(message);
      setAuthStatus('UNAUTHENTICATED');
      throw err;
    } finally {
      manualSignInInFlightRef.current = false;
      setLoadingAuth(false);
    }
  };

  // 4. Silent automatic per-session theme rotation on login/session entry
  useEffect(() => {
    if (authStatus !== 'AUTHENTICATED' || !currentUser?.userId) return;
    if (appliedThemeForUserRef.current === currentUser.userId) return;

    appliedThemeForUserRef.current = currentUser.userId;
    const chosen = pickNextSessionTheme(currentUser.lastThemeId);
    applyThemeToDocument(chosen);
    saveUserLastTheme(currentUser.userId, chosen.id);
  }, [authStatus, currentUser?.userId]);

  // 5. Attach real-time Firestore listeners ONLY after authStatus is AUTHENTICATED
  useEffect(() => {
    if (authStatus !== 'AUTHENTICATED' || !currentUser?.userId) {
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
  }, [authStatus, currentUser?.userId]);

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
        setCurrentUser((prev) =>
          prev
            ? {
                ...prev,
                seenFeatures: {
                  memoriasRecordar: true,
                  aniversarios: Boolean(prev.seenFeatures?.aniversarios),
                },
              }
            : prev
        );
        markFeatureSeen(currentUser.userId, currentUser.seenFeatures, 'memoriasRecordar');
      } else if (tab === 'aniversarios' && !currentUser.seenFeatures?.aniversarios) {
        setCurrentUser((prev) =>
          prev
            ? {
                ...prev,
                seenFeatures: {
                  memoriasRecordar: Boolean(prev.seenFeatures?.memoriasRecordar),
                  aniversarios: true,
                },
              }
            : prev
        );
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
    handledAuthUidRef.current = null;
    setInvalidAccess(null);
    setAuthError(null);
    setCurrentUser(null);
    setPendingOnboarding(null);
    setPendingIdentityUser(null);
    setPendingAssistantProfile(null);
    appliedThemeForUserRef.current = null;
    initialNotifQueueCapturedRef.current = false;
    reminderSyncedKeyRef.current = null;
    setCelebrationQueue([]);
    applyThemeToDocument(THEME_CATALOG[0]);
    setAuthStatus('UNAUTHENTICATED');
    setActiveTab('inicio');
  };

  if (authStatus === 'INITIALIZING') {
    return (
      <div className="min-h-screen va-canvas flex flex-col items-center justify-center p-6">
        <div className="va-glass-card px-10 py-9 flex flex-col items-center text-center space-y-4 max-w-sm w-full">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg"
            style={{
              backgroundImage: 'var(--va-btn-gradient)',
              color: 'var(--va-accent-fg)',
              boxShadow: '0 14px 28px -10px var(--va-accent-glow)',
            }}
          >
            <Heart className="w-7 h-7 fill-current" />
          </div>
          <div className="space-y-1">
            <p className="font-editorial text-3xl font-semibold" style={{ color: 'var(--va-text)' }}>
              VAMOS AMOR!
            </p>
            <p className="text-xs uppercase tracking-[0.2em]" style={{ color: 'var(--va-gold)' }}>
              Ofício &amp; Alice
            </p>
          </div>
          <div className="inline-flex items-center gap-2 text-xs sm:text-sm pt-1" style={{ color: 'var(--va-text-muted)' }}>
            <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--va-accent)' }} />
            <span>A verificar a sessão e preparar o vosso espaço...</span>
          </div>
        </div>
      </div>
    );
  }

  if (
    authStatus !== 'AUTHENTICATED' ||
    !currentUser ||
    pendingOnboarding ||
    pendingIdentityUser ||
    pendingAssistantProfile ||
    invalidAccess
  ) {
    return (
      <WelcomeAuthView
        registrationClosed={registrationClosed}
        pendingOnboarding={pendingOnboarding}
        pendingIdentityUser={pendingIdentityUser}
        pendingAssistantProfile={pendingAssistantProfile}
        invalidAccess={invalidAccess}
        loadingAuth={loadingAuth}
        errorMessage={authError}
        onEmailLogin={handleEmailLogin}
        onEmailRegister={handleEmailRegister}
        onOnboardingStarted={(fbUser, record) => {
          handledAuthUidRef.current = fbUser.uid;
          setPendingIdentityUser(null);
          setPendingOnboarding({ fbUser, record });
          setInvalidAccess(null);
          setAuthError(null);
        }}
        onOnboardingFailedAttempt={(failedAttempts) => {
          setPendingOnboarding((prev) =>
            prev
              ? {
                  ...prev,
                  record: { ...prev.record, failedAttempts },
                }
              : prev
          );
        }}
        onOnboardingCompleted={(verifiedProfile, closedNow) => {
          if (closedNow) {
            setRegistrationClosed(true);
          }
          handledAuthUidRef.current = verifiedProfile.userId;
          setPendingOnboarding(null);
          setPendingAssistantProfile(null);
          setPendingIdentityUser(null);
          setInvalidAccess(null);
          setCurrentUser(verifiedProfile);
          setAuthError(null);
          setAuthStatus('AUTHENTICATED');
          setActiveTab('inicio');
        }}
        onOnboardingBlocked={(title, message) => {
          handledAuthUidRef.current = null;
          setPendingOnboarding(null);
          setPendingIdentityUser(null);
          setPendingAssistantProfile(null);
          setCurrentUser(null);
          setAuthError(null);
          setInvalidAccess({ title, message });
          setAuthStatus('UNAUTHENTICATED');
        }}
        onAssistantVerified={(verifiedProfile) => {
          handledAuthUidRef.current = verifiedProfile.userId;
          setPendingAssistantProfile(null);
          setPendingOnboarding(null);
          setPendingIdentityUser(null);
          setInvalidAccess(null);
          setCurrentUser(verifiedProfile);
          setAuthError(null);
          setAuthStatus('AUTHENTICATED');
          setActiveTab('inicio');
        }}
        onClearInvalidAccess={() => {
          setInvalidAccess(null);
          setAuthError(null);
        }}
        onSignOutAll={handleLogout}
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
          <section className="va-glass-card relative overflow-hidden p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div
              className="pointer-events-none absolute -top-16 -right-12 w-56 h-56 rounded-full blur-3xl opacity-35"
              style={{ backgroundColor: 'var(--va-accent)' }}
              aria-hidden="true"
            />
            <div className="relative space-y-2 max-w-xl">
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.22em] font-semibold" style={{ color: 'var(--va-gold)' }}>
                <span>VAMOS AMOR! ❤️</span>
                <span aria-hidden="true">·</span>
                <span>Mural de 24 Horas</span>
              </div>
              <h2 className="font-editorial text-3xl sm:text-4xl font-semibold leading-tight" style={{ color: 'var(--va-text)' }}>
                Olá, {firstName}. Que memória vamos guardar hoje?
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
                As memórias publicadas ficam aqui durante 24 horas e depois passam automaticamente para o Baú permanente.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsComposerOpen(true)}
              className="va-btn-primary relative min-h-[48px] px-6 py-3.5 rounded-2xl text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">Guardar uma memória</span>
            </button>
          </section>

          {/* ASSISTENTE VAMOS AMOR Upcoming Birthday Spotlight when <= 30 days */}
          {partnerUpcomingBirthday && (
            <section
              className="va-glass-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border"
              style={{
                borderColor: 'var(--va-gold)',
                background: 'linear-gradient(135deg, var(--va-surface-glass) 0%, var(--va-gold-soft) 100%)',
              }}
            >
              <div className="flex items-start gap-4">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border"
                  style={{
                    backgroundColor: 'var(--va-gold-soft)',
                    borderColor: 'var(--va-gold)',
                    color: 'var(--va-gold)',
                  }}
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
            <div className="va-surface-card py-16 flex flex-col items-center justify-center gap-3 text-sm" style={{ color: 'var(--va-text-muted)' }}>
              <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--va-accent)' }} />
              <span>A carregar as vossas memórias...</span>
            </div>
          ) : activeHomePosts.length === 0 ? (
            <div className="va-surface-card overflow-hidden grid grid-cols-1 md:grid-cols-2 items-stretch">
              <div className="p-7 sm:p-9 flex flex-col justify-center space-y-4">
                <p className="text-xs uppercase tracking-[0.2em] font-semibold" style={{ color: 'var(--va-gold)' }}>
                  Mural das últimas 24 horas
                </p>
                <h3 className="font-editorial text-2xl sm:text-3xl font-semibold leading-tight" style={{ color: 'var(--va-text)' }}>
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
                    <span className="whitespace-nowrap">Guardar uma memória</span>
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
                      <span className="whitespace-nowrap">Ver {archivedCount} no Baú</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="relative aspect-[4/3] md:aspect-auto min-h-[220px]" style={{ backgroundColor: 'var(--va-surface-soft)' }}>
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
