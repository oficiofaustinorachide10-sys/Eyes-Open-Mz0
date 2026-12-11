import React from 'react';
import { motion } from 'motion/react';
import {
  Archive,
  BarChart3,
  Bell,
  Cake,
  CalendarHeart,
  Heart,
  Home,
  LogOut,
  Plus,
  PlusCircle,
  UserCircle2,
} from 'lucide-react';
import { AppTab, UserProfile } from '../types';
import { DriveImage } from './DriveMedia';

interface NavigationShellProps {
  currentUser: UserProfile;
  activeTab: AppTab;
  unreadNotificationsCount: number;
  onSelectTab: (tab: AppTab) => void;
  onOpenComposer: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const NovoBadge: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <span
    className={`va-novo-badge inline-flex items-center justify-center rounded-full bg-red-600 text-white font-bold uppercase tracking-wider leading-none shrink-0 border border-white/40 ${
      compact ? 'px-1.5 py-0.5 text-[8px]' : 'px-2 py-0.5 text-[9px]'
    }`}
  >
    NOVO
  </span>
);

export const NavigationShell: React.FC<NavigationShellProps> = ({
  currentUser,
  activeTab,
  unreadNotificationsCount,
  onSelectTab,
  onOpenComposer,
  onLogout,
  children,
}) => {
  const showRecordarNovo = !currentUser.seenFeatures?.memoriasRecordar;
  const showAniversariosNovo = !currentUser.seenFeatures?.aniversarios;

  const initials = currentUser.role === 'oficio' ? 'OF' : 'AB';
  const firstName = currentUser.fullName.split(' ')[0];

  const desktopNavItems: {
    id: AppTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    isAction?: boolean;
    novo?: boolean;
    badgeCount?: number;
  }[] = [
    { id: 'inicio', label: 'Início', icon: Home },
    { id: 'publicar', label: 'Publicar memória', icon: PlusCircle, isAction: true },
    { id: 'memorias', label: 'O nosso baú', icon: Archive },
    {
      id: 'recordar',
      label: 'Memórias para recordar',
      icon: CalendarHeart,
      novo: showRecordarNovo,
    },
    {
      id: 'aniversarios',
      label: 'Aniversários',
      icon: Cake,
      novo: showAniversariosNovo,
    },
    {
      id: 'notificacoes',
      label: 'Notificações',
      icon: Bell,
      badgeCount: unreadNotificationsCount,
    },
    { id: 'estatisticas', label: 'Estatísticas', icon: BarChart3 },
    { id: 'perfil', label: 'Perfil', icon: UserCircle2 },
  ];

  return (
    <div className="min-h-screen va-canvas flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside
        className="hidden md:flex md:flex-col md:w-72 md:shrink-0 md:sticky md:top-0 md:h-screen backdrop-blur-2xl border-r px-5 py-6 justify-between z-20"
        style={{
          backgroundColor: 'var(--va-header-glass)',
          borderColor: 'var(--va-border)',
        }}
      >
        <div className="space-y-6 overflow-y-auto no-scrollbar pr-1">
          <button
            type="button"
            onClick={() => onSelectTab('inicio')}
            className="w-full px-2 py-1 text-left space-y-1 cursor-pointer group"
          >
            <div className="flex items-center gap-3">
              <div
                className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 shadow-sm transition-transform group-hover:scale-105"
                style={{
                  backgroundImage: 'var(--va-btn-gradient)',
                  color: 'var(--va-accent-fg)',
                  boxShadow: '0 8px 18px -6px var(--va-accent-glow)',
                }}
              >
                <Heart className="w-4 h-4 fill-current" />
              </div>
              <div className="min-w-0">
                <h1
                  className="font-editorial text-2xl font-semibold tracking-tight leading-none"
                  style={{ color: 'var(--va-text)' }}
                >
                  VAMOS AMOR!
                </h1>
                <p className="text-[11px] mt-1 tracking-wide" style={{ color: 'var(--va-text-muted)' }}>
                  Ofício &amp; Alice · Privado
                </p>
              </div>
            </div>
          </button>

          <nav className="space-y-1.5" aria-label="Menu principal">
            {desktopNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = !item.isAction && activeTab === item.id;

              if (item.isAction) {
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={onOpenComposer}
                    className="va-btn-primary w-full min-h-[46px] px-4 py-2.5 rounded-2xl text-sm font-medium flex items-center gap-3 cursor-pointer my-2.5"
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className="relative w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl text-sm font-medium flex items-center justify-between gap-2 transition-all cursor-pointer hover:translate-x-0.5"
                  style={
                    isActive
                      ? {
                          backgroundColor: 'var(--va-accent-soft)',
                          color: 'var(--va-accent)',
                          border: '1px solid var(--va-border-strong)',
                        }
                      : {
                          color: 'var(--va-text-muted)',
                          border: '1px solid transparent',
                        }
                  }
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>

                  {item.novo && <NovoBadge />}

                  {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                    <span
                      className="min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center tabular-nums shrink-0"
                      style={{
                        backgroundImage: 'var(--va-btn-gradient)',
                        color: 'var(--va-accent-fg)',
                      }}
                    >
                      {item.badgeCount > 99 ? '99+' : item.badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Footer inside Sidebar */}
        <div className="pt-4 border-t space-y-2.5" style={{ borderColor: 'var(--va-border)' }}>
          <button
            type="button"
            onClick={() => onSelectTab('perfil')}
            className="w-full flex items-center gap-3 px-2.5 py-2 rounded-2xl text-left transition-colors cursor-pointer"
            style={{
              backgroundColor: activeTab === 'perfil' ? 'var(--va-accent-soft)' : 'transparent',
            }}
          >
            {currentUser.photoURL ? (
              <DriveImage
                src={currentUser.photoURL}
                alt={currentUser.fullName}
                className="w-10 h-10 rounded-full object-cover border-2 shrink-0"
                style={{ borderColor: 'var(--va-gold)' }}
              />
            ) : (
              <div
                className="w-10 h-10 rounded-full border-2 flex items-center justify-center text-xs font-semibold shrink-0"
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
                {firstName}
              </p>
              <p className="text-xs truncate" style={{ color: 'var(--va-text-muted)' }}>
                {currentUser.fullName}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[42px] px-3 rounded-xl text-xs font-medium flex items-center gap-2 transition-colors hover:opacity-80 cursor-pointer"
            style={{ color: 'var(--va-text-muted)' }}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Terminar sessão</span>
          </button>
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <header
        className="md:hidden sticky top-0 z-30 backdrop-blur-2xl border-b px-3.5 h-[56px] flex items-center justify-between gap-2"
        style={{
          backgroundColor: 'var(--va-header-glass)',
          borderColor: 'var(--va-border)',
        }}
      >
        <button
          type="button"
          onClick={() => onSelectTab('inicio')}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer"
        >
          <span
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-sm"
            style={{
              backgroundImage: 'var(--va-btn-gradient)',
              color: 'var(--va-accent-fg)',
            }}
          >
            <Heart className="w-3.5 h-3.5 fill-current" />
          </span>
          <span
            className="font-editorial text-xl font-semibold truncate"
            style={{ color: 'var(--va-text)' }}
          >
            VAMOS AMOR!
          </span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onSelectTab('notificacoes')}
            aria-label="Notificações"
            className="relative min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center cursor-pointer transition-colors"
            style={{
              color: activeTab === 'notificacoes' ? 'var(--va-accent)' : 'var(--va-text)',
              backgroundColor: activeTab === 'notificacoes' ? 'var(--va-accent-soft)' : 'transparent',
            }}
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationsCount > 0 && (
              <span
                className="absolute top-1.5 right-1.5 min-w-[17px] h-[17px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center tabular-nums"
                style={{
                  backgroundImage: 'var(--va-btn-gradient)',
                  color: 'var(--va-accent-fg)',
                }}
              >
                {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('estatisticas')}
            aria-label="Estatísticas"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center cursor-pointer transition-colors"
            style={{
              color: activeTab === 'estatisticas' ? 'var(--va-accent)' : 'var(--va-text)',
              backgroundColor: activeTab === 'estatisticas' ? 'var(--va-accent-soft)' : 'transparent',
            }}
          >
            <BarChart3 className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('perfil')}
            aria-label="Perfil"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center cursor-pointer"
          >
            {currentUser.photoURL ? (
              <DriveImage
                src={currentUser.photoURL}
                alt={currentUser.fullName}
                className="w-8 h-8 rounded-full object-cover border-2"
                style={{ borderColor: activeTab === 'perfil' ? 'var(--va-accent)' : 'var(--va-gold)' }}
              />
            ) : (
              <span
                className="w-8 h-8 rounded-full border-2 flex items-center justify-center text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--va-accent-soft)',
                  borderColor: 'var(--va-gold)',
                  color: 'var(--va-accent)',
                }}
              >
                {initials}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 pb-24 md:pb-12">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8"
        >
          {children}
        </motion.div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegação móvel"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 backdrop-blur-2xl border-t pb-safe"
        style={{
          backgroundColor: 'var(--va-header-glass)',
          borderColor: 'var(--va-border)',
        }}
      >
        <div className="grid grid-cols-5 items-center h-[64px] px-1">
          <button
            type="button"
            onClick={() => onSelectTab('inicio')}
            className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] cursor-pointer"
            style={{ color: activeTab === 'inicio' ? 'var(--va-accent)' : 'var(--va-text-muted)' }}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] font-medium whitespace-nowrap">Início</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('memorias')}
            className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] cursor-pointer"
            style={{ color: activeTab === 'memorias' ? 'var(--va-accent)' : 'var(--va-text-muted)' }}
          >
            <Archive className="w-5 h-5" />
            <span className="text-[10px] font-medium whitespace-nowrap">Baú</span>
          </button>

          <button
            type="button"
            onClick={onOpenComposer}
            aria-label="Publicar memória"
            className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] cursor-pointer"
          >
            <span
              className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-lg transition-transform active:scale-95"
              style={{
                backgroundImage: 'var(--va-btn-gradient)',
                color: 'var(--va-accent-fg)',
                boxShadow: '0 8px 20px -6px var(--va-accent-glow)',
              }}
            >
              <Plus className="w-5 h-5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('recordar')}
            className="relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] cursor-pointer"
            style={{ color: activeTab === 'recordar' ? 'var(--va-accent)' : 'var(--va-text-muted)' }}
          >
            <CalendarHeart className="w-5 h-5" />
            <span className="text-[10px] font-medium whitespace-nowrap">Recordar</span>
            {showRecordarNovo && (
              <span className="absolute top-0.5 right-1">
                <NovoBadge compact />
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('aniversarios')}
            className="relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] cursor-pointer"
            style={{ color: activeTab === 'aniversarios' ? 'var(--va-accent)' : 'var(--va-text-muted)' }}
          >
            <Cake className="w-5 h-5" />
            <span className="text-[10px] font-medium whitespace-nowrap">Anivers.</span>
            {showAniversariosNovo && (
              <span className="absolute top-0.5 right-1">
                <NovoBadge compact />
              </span>
            )}
          </button>
        </div>
      </nav>
    </div>
  );
};
