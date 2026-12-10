import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import { Archive, Loader2, Plus } from 'lucide-react';
import emptyKeepsakeImg from './assets/images/vamos_amor_empty_keepsake_1796932894284.jpg';
import {
  ArchiveDayMeta,
  AppTab,
  MemoryPost,
  PostReaction,
  PostViewRecord,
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
  subscribeArchiveDays,
  subscribeCoupleUsers,
  subscribePosts,
  subscribeReactions,
  subscribeViews,
} from './lib/db';
import { WelcomeAuthView } from './components/WelcomeAuthView';
import { NavigationShell } from './components/NavigationShell';
import { MemoryCard } from './components/MemoryCard';
import { MemoryComposerModal } from './components/MemoryComposerModal';
import { MemoryDetailModal } from './components/MemoryDetailModal';
import { ArchiveVaultView } from './components/ArchiveVaultView';
import { StatsView } from './components/StatsView';
import { ProfilesView } from './components/ProfilesView';

const HOME_PAGE_SIZE = 10;

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [pendingIdentityUser, setPendingIdentityUser] = useState<FirebaseUser | null>(null);
  const [pendingAliceUser, setPendingAliceUser] = useState<FirebaseUser | null>(null);
  const [pendingOficioProfile, setPendingOficioProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const isManualSignInRef = useRef(false);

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
  const [dataLoaded, setDataLoaded] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // 1. Validate Firestore connectivity on boot
  useEffect(() => {
    testFirestoreConnection();
  }, []);

  // 2. Live 15s clock tick for 24-hour expiration accuracy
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
        setPendingAliceUser(null);
        setPendingOficioProfile(null);
        setAuthReady(true);
        return;
      }

      try {
        const res = await evaluateSignedInUser(fbUser, 'returning');
        if (res.status === 'authenticated') {
          setCurrentUser(res.profile);
          setPendingIdentityUser(null);
          setPendingAliceUser(null);
          setAuthError(null);
        } else if (res.status === 'identity_required') {
          setPendingIdentityUser(res.fbUser);
          setPendingAliceUser(null);
          setCurrentUser(null);
        } else {
          setAuthError(res.reason);
          setPendingIdentityUser(null);
          setPendingAliceUser(null);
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
        setPendingAliceUser(null);
        if (result.showOficioWelcome) {
          setPendingOficioProfile(result.profile);
          setCurrentUser(null);
        } else {
          setCurrentUser(result.profile);
        }
      } else if (result.status === 'identity_required') {
        setPendingIdentityUser(result.fbUser);
        setPendingAliceUser(null);
        setCurrentUser(null);
      } else {
        setAuthError(result.reason);
        setPendingIdentityUser(null);
        setPendingAliceUser(null);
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

  // 4. Attach real-time Firestore listeners ONLY after auth is ready and user is verified
  useEffect(() => {
    if (!authReady || !currentUser?.userId) {
      setPosts([]);
      setReactions([]);
      setViews([]);
      setCoupleUsers([]);
      setArchiveDays({});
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

    return () => {
      unsubUsers();
      unsubPosts();
      unsubReactions();
      unsubViews();
      unsubArchiveDays();
    };
  }, [authReady, currentUser?.userId]);

  // 5. Automatically archive any posts that completed 24 hours
  useEffect(() => {
    if (!currentUser || posts.length === 0) return;
    archiveExpiredPostsInFirestore(posts);
  }, [posts, nowMs, currentUser?.userId]);

  // Derived indexes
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

  // Active 24h Home Posts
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

  const handleLogout = async () => {
    await logoutExclusive();
    setCurrentUser(null);
    setPendingIdentityUser(null);
    setPendingAliceUser(null);
    setPendingOficioProfile(null);
    setActiveTab('inicio');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FDFBFA] flex flex-col items-center justify-center p-6 space-y-4">
        <p className="font-editorial text-3xl font-semibold text-[#6B1D36]">
          VAMOS AMOR!
        </p>
        <div className="inline-flex items-center gap-2 text-sm text-[#6E565F]">
          <Loader2 className="w-4 h-4 animate-spin text-[#6B1D36]" />
          <span>A preparar o vosso espaço privado...</span>
        </div>
      </div>
    );
  }

  if (!currentUser || pendingIdentityUser || pendingAliceUser || pendingOficioProfile) {
    return (
      <WelcomeAuthView
        pendingIdentityUser={pendingIdentityUser}
        pendingAliceUser={pendingAliceUser}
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
        onProceedToAliceQuiz={(fbUser) => {
          setPendingIdentityUser(null);
          setPendingAliceUser(fbUser);
          setAuthError(null);
        }}
        onAliceBound={(profile) => {
          setPendingIdentityUser(null);
          setPendingAliceUser(null);
          setCurrentUser(profile);
          setAuthError(null);
        }}
        onCancelPendingAuth={async () => {
          setPendingIdentityUser(null);
          setPendingAliceUser(null);
          setPendingOficioProfile(null);
          setAuthError(null);
        }}
      />
    );
  }

  const firstName = currentUser.fullName.split(' ')[0];
  const displayedHomePosts = activeHomePosts.slice(0, homeVisibleCount);
  const hasMoreHome = activeHomePosts.length > homeVisibleCount;

  return (
    <NavigationShell
      currentUser={currentUser}
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setActiveTab(tab);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      onOpenComposer={() => setIsComposerOpen(true)}
      onLogout={handleLogout}
    >
      {activeTab === 'inicio' && (
        <div className="space-y-8">
          {/* Personalized Welcome Header & Primary CTA */}
          <section className="bg-white border border-[#EFE4E7] rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <p className="text-xs uppercase tracking-[0.2em] text-[#C59B57] font-semibold">
                VAMOS AMOR! ❤️
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#23151B]">
                Olá, {firstName}. Que memória vamos guardar hoje?
              </h2>
              <p className="text-xs sm:text-sm text-[#6E565F]">
                As memórias publicadas ficam aqui durante 24 horas e depois passam automaticamente para o Baú.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsComposerOpen(true)}
              className="min-h-[48px] px-6 py-3.5 rounded-xl bg-[#6B1D36] hover:bg-[#531428] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">Guardar uma memória</span>
            </button>
          </section>

          {/* Feed Content */}
          {!dataLoaded ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-sm text-[#6E565F]">
              <Loader2 className="w-6 h-6 animate-spin text-[#6B1D36]" />
              <span>A carregar as vossas memórias...</span>
            </div>
          ) : activeHomePosts.length === 0 ? (
            <div className="bg-white border border-[#EFE4E7] rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-2 items-center">
              <div className="p-7 sm:p-9 space-y-4">
                <p className="text-xs uppercase tracking-[0.18em] text-[#C59B57] font-semibold">
                  Mural das últimas 24 horas
                </p>
                <h3 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#23151B]">
                  Nenhuma memória recente no mural de hoje
                </h3>
                <p className="text-sm text-[#6E565F] leading-relaxed">
                  Guarde uma fotografia, um vídeo ou algumas palavras especiais para partilhar hoje.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsComposerOpen(true)}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#6B1D36] hover:bg-[#531428] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Guardar uma memória</span>
                  </button>

                  {archivedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('memorias')}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#EFE4E7] hover:bg-[#FAF1F3] text-xs sm:text-sm font-medium text-[#6B1D36] inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Archive className="w-4 h-4" />
                      <span>Ver {archivedCount} no Baú</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="aspect-[4/3] bg-[#FAF1F3]">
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
                    className="min-h-[44px] px-6 py-2.5 rounded-xl bg-white border border-[#EFE4E7] hover:bg-[#FAF1F3] text-sm font-medium text-[#6B1D36] cursor-pointer"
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

      {activeTab === 'estatisticas' && <StatsView posts={posts} nowMs={nowMs} />}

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
          onPublished={() => setActiveTab('inicio')}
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
    </NavigationShell>
  );
}
